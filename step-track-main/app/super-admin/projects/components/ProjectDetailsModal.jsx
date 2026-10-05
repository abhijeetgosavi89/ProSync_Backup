"use client";
import React, { useState, useEffect } from "react";
import {
    Modal,
    ModalContent,
    ModalHeader,
    ModalBody,
    ModalFooter,
    Button,
    Chip,
    Spinner,
    Card,
    CardBody,
    Avatar,
    Divider,
    Tooltip,
} from "@heroui/react";
import {
    FolderKanban,
    Calendar,
    Building2,
    Users,
    Clock,
    CheckCircle2,
    Activity,
    ExternalLink,
    Tag,
    ListTodo,
    GraduationCap,
    ClipboardCheck,
    ArrowLeft,
    FileText,
    Link2,
    Timer,
    MessageSquare,
    RotateCcw,
    Building,
    UserX,
    Pencil,
    ChevronRight,
} from "lucide-react";
import { useSelector } from "react-redux";
import { GetCall, PostCall } from "@/app/assets/apicall";
import { toast } from "sonner";
import { useLinkedProjects } from "@/app/hooks/useLinkedProjects";
import { useTheme } from "@/app/components/ThemeProvider";
import moment from "moment";

const ProjectDetailsModal = ({ isOpen, onClose, project }) => {
    const user = useSelector((state) => state.user.user);
    const { theme, currentColors } = useTheme();
    const isDark = theme === "dark";

    const [loading, setLoading] = useState(true);
    const [tasks, setTasks] = useState({
        live: [],
        training: [],
        revisions: [],
        completed: []
    });
    const [activeTab, setActiveTab] = useState("all");
    const [stats, setStats] = useState({
        total: 0,
        live: 0,
        training: 0,
        revisions: 0,
        completed: 0
    });

    // Task Detail Modal state
    const [selectedTask, setSelectedTask] = useState(null);
    const [showTaskDetail, setShowTaskDetail] = useState(false);
    const [taskDetailLoading, setTaskDetailLoading] = useState(false);

    // Fetch full task details (including workLogs) when switching to task detail view
    useEffect(() => {
        if (showTaskDetail && selectedTask?._id && !selectedTask.workLogsFetched) {
            const fetchTaskDetail = async () => {
                setTaskDetailLoading(true);
                try {
                    const res = await GetCall(`task/${selectedTask._id}`, {}, user?.token);
                    if (res?.status === 200 && res.data) {
                        setSelectedTask(prev => ({
                            ...prev,
                            ...res.data,
                            workLogsFetched: true
                        }));
                    }
                } catch (err) {
                    console.error("Failed to fetch detailed task", err);
                    setSelectedTask(prev => ({ ...prev, workLogsFetched: true }));
                } finally {
                    setTaskDetailLoading(false);
                }
            };
            fetchTaskDetail();
        }
    }, [showTaskDetail, selectedTask?._id, user?.token]);

    // Link Project info
    const { isProjectLinked, getLinkedNumbers } = useLinkedProjects();
    const isLinked = isProjectLinked(project?.projectNumber);
    const linkedNumbers = getLinkedNumbers(project?.projectNumber);
    const canUnlink = user?.email === "it@stepron.com";
    const [unlinking, setUnlinking] = useState(false);

    const handleUnlink = async () => {
        if (!project?._id || !user?.token) return;
        if (!window.confirm("Are you sure you want to unlink this project from its group?")) return;
        
        setUnlinking(true);
        try {
            const res = await PostCall("project/unlink", { projectId: project._id }, user.token);
            if (res?.status === 200) {
                toast.success("Project unlinked successfully.");
                // Reload window to refresh all the Redux stores and UI states since unlinking is a rare structural change
                setTimeout(() => window.location.reload(), 1000); 
            } else {
                toast.error(res?.data?.message || "Failed to unlink project");
            }
        } catch (err) {
            console.error("Unlink error:", err);
            toast.error("Error unlinking project");
        } finally {
            setUnlinking(false);
        }
    };

    const primaryColor = currentColors?.primary
        ? `hsl(${currentColors.primary})`
        : "#3B82F6";

    const styles = {
        modal: isDark
            ? "bg-gray-900 border-white/10"
            : "bg-white border-gray-200",
        text: isDark
            ? "text-white"
            : "text-gray-900",
        textSecondary: isDark
            ? "text-gray-400"
            : "text-gray-600",
        textMuted: isDark
            ? "text-gray-500"
            : "text-gray-400",
        card: isDark
            ? "bg-white/5 border-white/10"
            : "bg-gray-50 border-gray-100",
        taskCard: isDark
            ? "bg-white/5 hover:bg-white/10 border-white/10"
            : "bg-white hover:bg-gray-50 border-gray-200",
        section: isDark
            ? "bg-white/5 border-white/10"
            : "bg-gray-50 border-gray-100",
        tabActive: isDark
            ? "bg-white/10 border-white/20"
            : "bg-white border-gray-200 shadow-sm",
        tabInactive: isDark
            ? "bg-transparent hover:bg-white/5"
            : "bg-transparent hover:bg-gray-100",
    };

    // Revision category colors and icons
    const revisionCategories = {
        "RWK By Co.": {
            label: "Rework by CO",
            shortLabel: "RWK by CO",
            color: "#EF4444",
            bgColor: isDark ? "rgba(239, 68, 68, 0.15)" : "rgba(239, 68, 68, 0.1)",
            icon: Building
        },
        "RWK By Client": {
            label: "Rework by Client",
            shortLabel: "RWK by Client",
            color: "#F59E0B",
            bgColor: isDark ? "rgba(245, 158, 11, 0.15)" : "rgba(245, 158, 11, 0.1)",
            icon: UserX
        },
        "RWK By Designer": {
            label: "Rework by Designer",
            shortLabel: "RWK by Designer",
            color: "#8B5CF6",
            bgColor: isDark ? "rgba(139, 92, 246, 0.15)" : "rgba(139, 92, 246, 0.1)",
            icon: Pencil
        }
    };

    const tabConfig = [
        { key: "all", label: "All", icon: ListTodo, color: styles.text },
        { key: "live", label: "Live", icon: Activity, color: "#3B82F6" },
        { key: "training", label: "Training", icon: GraduationCap, color: "#8B5CF6" },
        { key: "revisions", label: "Revisions", icon: RotateCcw, color: "#F59E0B" },
        { key: "completed", label: "Completed", icon: CheckCircle2, color: "#22C55E" },
    ];

    useEffect(() => {
        if (isOpen && project) {
            fetchAllProjectTasks();
            setShowTaskDetail(false);
            setSelectedTask(null);
            setActiveTab("all");
        }
    }, [isOpen, project]);

    const fetchAllProjectTasks = async () => {
        if (!project?.projectNumber || !user?.token) return;

        setLoading(true);
        try {
            const query = { limit: 1000, search: project.projectNumber };
            const [liveRes, completedRes, trainingRes] = await Promise.all([
                GetCall("task", query, user.token).catch(() => ({ status: 200, data: { tasks: [] } })),
                GetCall("completed-live-task", query, user.token).catch(() => ({ status: 200, data: { tasks: [] } })),
                GetCall("training-task", { limit: 1000 }, user.token).catch(() => ({ status: 200, data: { tasks: [] } }))
            ]);

            let liveTasks = [];
            let completedTasks = [];
            let trainingTasks = [];
            let revisionTasks = [];

            if (liveRes.status === 200 && liveRes.data?.tasks) {
                const allLiveTasks = flattenTasksFromGroups(liveRes.data.tasks);
                const projectLiveTasks = filterByProject(allLiveTasks, project);

                projectLiveTasks.forEach(task => {
                    if (task.taskType === "Revision" || task.revisionNumber > 0) {
                        revisionTasks.push(task);
                    } else {
                        liveTasks.push(task);
                    }
                });
            }

            if (completedRes.status === 200 && completedRes.data?.tasks) {
                const allCompletedTasks = flattenTasksFromGroups(completedRes.data.tasks);
                const projectCompletedTasks = filterByProject(allCompletedTasks, project);

                projectCompletedTasks.forEach(task => {
                    if (task.taskType === "Revision" || task.revisionNumber > 0) {
                        if (!revisionTasks.find(r => r._id === task._id)) {
                            revisionTasks.push(task);
                        }
                    } else {
                        completedTasks.push(task);
                    }
                });
            }

            if (trainingRes.status === 200 && trainingRes.data?.tasks) {
                // Ensure we always flatten if it's grouped, or use as is if flat
                const rawTasks = trainingRes.data.tasks;
                const allTrainingTasks = Array.isArray(rawTasks) && rawTasks.length > 0 && rawTasks[0].tasks
                    ? flattenTasksFromGroups(rawTasks)
                    : (Array.isArray(rawTasks) ? rawTasks : []);

                const projectTrainingAll = filterByProject(allTrainingTasks, project);

                projectTrainingAll.forEach(task => {
                    const status = (task.draftingStatus || task.status || "").toLowerCase();
                    if (status.includes("complete")) {
                        completedTasks.push(task);
                    } else {
                        trainingTasks.push(task);
                    }
                });
            }

            revisionTasks.sort((a, b) => (a.revisionNumber || 0) - (b.revisionNumber || 0));

            setTasks({
                live: liveTasks,
                training: trainingTasks,
                revisions: revisionTasks,
                completed: completedTasks
            });

            setStats({
                total: liveTasks.length + trainingTasks.length + revisionTasks.length + completedTasks.length,
                live: liveTasks.length,
                training: trainingTasks.length,
                revisions: revisionTasks.length,
                completed: completedTasks.length
            });
        } catch (error) {
            console.error("Error fetching project tasks:", error);
        } finally {
            setLoading(false);
        }
    };

    const flattenTasksFromGroups = (groups) => {
        const allTasks = [];
        if (Array.isArray(groups)) {
            groups.forEach(group => {
                if (group.tasks && Array.isArray(group.tasks)) {
                    allTasks.push(...group.tasks);
                }
            });
        }
        return allTasks;
    };

    const filterByProject = (tasks, project) => {
        if (!project || !tasks) return [];
        
        // Also support fetching tasks for linked projects automatically!
        const projectNum = project.projectNumber || "";
        const allAssociatedNumbers = getLinkedNumbers 
            ? [projectNum, ...getLinkedNumbers(projectNum)]
            : [projectNum];

        return tasks.filter(task => {
            // Check all possible project identifiers with robust string comparison
            const taskProj = task.project || {};
            const projectId = project._id?.toString() || "";
            const tProjectNum = taskProj.projectNumber || task.projectNumber || "";
            const tProjectId = taskProj._id?.toString() || task.projectId?.toString() || "";

            return (
                allAssociatedNumbers.includes(tProjectNum) ||
                tProjectId === projectId
            );
        });
    };

    const getStatusColor = (status) => {
        const statusLower = status?.toLowerCase() || "";
        if (statusLower.includes("complete")) return "success";
        if (statusLower.includes("progress") || statusLower.includes("working")) return "primary";
        if (statusLower.includes("pending") || statusLower.includes("queue")) return "warning";
        if (statusLower.includes("hold") || statusLower.includes("block")) return "danger";
        return "default";
    };

    const getPriorityColor = (priority) => {
        const p = priority?.toLowerCase() || "";
        if (p === "high" || p === "urgent") return "danger";
        if (p === "medium") return "warning";
        return "default";
    };

    const formatRevisionLabel = (task) => {
        const revNum = task.revisionNumber || 1;
        const category = task.revisionCategory || "";
        const categoryInfo = revisionCategories[category];

        if (categoryInfo) {
            return `Rev${revNum} (${categoryInfo.shortLabel})`;
        }
        return `Revision ${revNum}`;
    };

    const getRevisionCategoryInfo = (category) => {
        return revisionCategories[category] || {
            label: category || "Unknown",
            shortLabel: category || "Unknown",
            color: "#6B7280",
            bgColor: isDark ? "rgba(107, 114, 128, 0.15)" : "rgba(107, 114, 128, 0.1)",
            icon: RotateCcw
        };
    };

    // Calculate employee hours from workLogs
    const getEmployeeHours = (employee) => {
        if (!employee?.workLogs) return { task: 0, qc: 0, estimated: 0 };

        // workLogs can be object or array
        if (Array.isArray(employee.workLogs)) {
            let taskH = 0;
            let qcH = 0;
            employee.workLogs.forEach(log => {
                taskH += parseFloat(log.hours) || 0;
                qcH += parseFloat(log.qcHours) || 0;
            });
            // Also check for employee level manual override if worklogs are empty? 
            // Usually we trust worklogs sum. But EnhancedModernTaskView adds employee.taskHours if worklogs empty?
            // "const totalTaskH = empTaskHours || logTaskHours;"

            const empTaskHours = parseFloat(employee.taskHours) || 0;
            const empQcHours = parseFloat(employee.qcHours) || 0;

            // If worklogs exist, use them. If not, check direct fields.
            // EnhancedModernTaskView logic: "const totalTaskH = empTaskHours || logTaskHours;"
            // It seems it prefers explicit field if worklogs are 0? Or precedence?
            // "const totalTaskH = empTaskHours || logTaskHours;" means if empTaskHours is set, use it. 
            // Wait, usually worklogs sum up to empTaskHours in some systems, or they are separate.
            // Let's stick to EnhancedModernTaskView logic:

            return {
                task: empTaskHours || taskH,
                qc: empQcHours || qcH,
                estimated: 0
            };
        }

        // Legacy/Object structure support
        return {
            task: parseFloat(employee.workLogs.hours || employee.workLogs.actualHours) || 0,
            qc: parseFloat(employee.workLogs.qcHours) || 0,
            estimated: parseFloat(employee.workLogs.estimatedHours) || 0
        };
    };

    // Calculate total hours for a task
    const getTaskTotalHours = (task) => {
        // ALWAYS use the pre-calculated task-level fields for the top-level aggregation.
        // Reason: List APIs (like getCompletedTask) often omit employee.workLogs to save payload size.
        // Summing omitted workLogs results in 0.0h, even when there's task data.
        const totalTask = parseFloat(task?.draftingHours) || 0;
        const totalQc = parseFloat(task?.qcHours) || 0;

        return {
            task: totalTask,
            qc: totalQc,
            total: totalTask + totalQc,
            estimated: 0 // Estimated deprecated in this view
        };
    };

    const handleTaskClick = (task, type) => {
        setSelectedTask({ ...task, taskType: type });
        setShowTaskDetail(true);
    };

    const renderTaskCard = (task, type) => {
        const firstEmployee = task.employee?.[0];
        const employeeCount = task.employee?.length || 0;
        const taskHours = getTaskTotalHours(task);

        const isRevision = type === "revision";
        const revisionInfo = isRevision ? getRevisionCategoryInfo(task.revisionCategory) : null;
        const RevisionIcon = revisionInfo?.icon || RotateCcw;

        return (
            <div
                key={task._id}
                onClick={() => handleTaskClick(task, type)}
                className={`p-3 rounded-lg border transition-all cursor-pointer ${styles.taskCard} hover:scale-[1.01] hover:shadow-md group`}
            >
                <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                        {/* Icon */}
                        <div
                            className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
                            style={{
                                backgroundColor: isRevision
                                    ? revisionInfo?.bgColor
                                    : type === "live" ? "rgba(59, 130, 246, 0.1)"
                                        : type === "training" ? "rgba(139, 92, 246, 0.1)"
                                            : "rgba(34, 197, 94, 0.1)"
                            }}
                        >
                            {type === "live" && <Activity className="w-4 h-4 text-blue-500" />}
                            {type === "training" && <GraduationCap className="w-4 h-4 text-purple-500" />}
                            {type === "completed" && <CheckCircle2 className="w-4 h-4 text-green-500" />}
                            {type === "revision" && (
                                <RevisionIcon className="w-4 h-4" style={{ color: revisionInfo?.color }} />
                            )}
                        </div>

                        {/* Content */}
                        <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                                <p className={`font-medium truncate ${styles.text}`}>
                                    {task.orderType || task.taskDescription || "Task"}
                                </p>
                                {isRevision && (
                                    <span
                                        className="text-[10px] font-medium px-1.5 py-0.5 rounded flex-shrink-0"
                                        style={{
                                            backgroundColor: revisionInfo?.bgColor,
                                            color: revisionInfo?.color
                                        }}
                                    >
                                        Rev{task.revisionNumber || 1}
                                    </span>
                                )}
                            </div>
                            <div className={`text-xs ${styles.textSecondary} flex items-center gap-3 mt-1`}>
                                {firstEmployee && (
                                    <span className="flex items-center gap-1">
                                        <Users className="w-3 h-3" />
                                        {firstEmployee.name}{employeeCount > 1 ? ` +${employeeCount - 1}` : ''}
                                    </span>
                                )}
                                {(task.assignedDate || task.createdAt) && (
                                    <span className="flex items-center gap-1">
                                        <Calendar className="w-3 h-3" />
                                        {moment(task.assignedDate || task.createdAt).format("MMM DD")}
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Right side - Stats & Status */}
                    <div className="flex items-center gap-3">
                        {/* Hours Pill */}
                        {(taskHours.total > 0) && (
                            <div className={`flex flex-col items-end mr-1`}>
                                <div className="flex items-center gap-1">
                                    <Clock className="w-3 h-3 text-gray-400" />
                                    <span className={`text-xs font-bold ${styles.text}`}>
                                        {taskHours.total.toFixed(1)}h
                                    </span>
                                </div>
                                {/* Miniature Breakdown */}
                                <div className="flex items-center gap-1.5 opacity-70">
                                    {taskHours.task > 0 && <span className="text-[10px] text-blue-500">D:{taskHours.task.toFixed(1)}</span>}
                                    {taskHours.qc > 0 && <span className="text-[10px] text-purple-500">Q:{taskHours.qc.toFixed(1)}</span>}
                                </div>
                            </div>
                        )}

                        <div className="flex flex-col items-end gap-1">
                            <Chip
                                size="sm"
                                color={getStatusColor(task.draftingStatus || task.status)}
                                variant="flat"
                                className="text-xs"
                            >
                                {task.draftingStatus || task.status || "Pending"}
                            </Chip>
                            {task.priority && (
                                <Chip
                                    size="sm"
                                    color={getPriorityColor(task.priority)}
                                    variant="dot"
                                    className="text-xs"
                                >
                                    {task.priority}
                                </Chip>
                            )}
                        </div>
                        <ChevronRight className={`w-4 h-4 ${styles.textMuted} group-hover:translate-x-0.5 transition-transform`} />
                    </div>
                </div>
            </div>
        );
    };

    // Task Detail View Component
    const TaskDetailView = () => {
        if (!selectedTask) return null;

        const taskHours = getTaskTotalHours(selectedTask);
        const isRevision = selectedTask.taskType === "revision" || selectedTask.revisionNumber > 0;
        const revisionInfo = isRevision ? getRevisionCategoryInfo(selectedTask.revisionCategory) : null;
        const RevisionIcon = revisionInfo?.icon || RotateCcw;

        return (
            <div className="space-y-4">
                {/* Back Button */}
                <Button
                    variant="light"
                    size="sm"
                    onPress={() => setShowTaskDetail(false)}
                    startContent={<ArrowLeft className="w-4 h-4" />}
                    className={styles.textSecondary}
                >
                    Back to Tasks
                </Button>

                {/* Task Header */}
                <div className={`p-4 rounded-xl border ${styles.section}`}>
                    <div className="flex items-start justify-between gap-4">
                        <div className="flex-1">
                            <div className="flex items-center gap-2 mb-2">
                                {selectedTask.taskType === "live" && <Activity className="w-5 h-5 text-blue-500" />}
                                {selectedTask.taskType === "training" && <GraduationCap className="w-5 h-5 text-purple-500" />}
                                {selectedTask.taskType === "completed" && <CheckCircle2 className="w-5 h-5 text-green-500" />}
                                {selectedTask.taskType === "revision" && (
                                    <RevisionIcon className="w-5 h-5" style={{ color: revisionInfo?.color }} />
                                )}
                                <h3 className={`text-lg font-semibold ${styles.text}`}>
                                    {selectedTask.orderType || selectedTask.taskDescription || "Task Details"}
                                </h3>
                            </div>
                            <p className={`text-sm ${styles.textSecondary}`}>
                                {selectedTask.project?.projectName || project?.projectName}
                            </p>

                            {isRevision && (
                                <div
                                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium mt-3"
                                    style={{
                                        backgroundColor: revisionInfo?.bgColor,
                                        color: revisionInfo?.color
                                    }}
                                >
                                    <RotateCcw className="w-4 h-4" />
                                    {formatRevisionLabel(selectedTask)}
                                </div>
                            )}
                        </div>
                        <div className="flex flex-col items-end gap-2">
                            <Chip
                                size="md"
                                color={getStatusColor(selectedTask.draftingStatus)}
                                variant="flat"
                            >
                                {selectedTask.draftingStatus || "Pending"}
                            </Chip>
                            {selectedTask.priority && (
                                <Chip
                                    size="sm"
                                    color={getPriorityColor(selectedTask.priority)}
                                    variant="dot"
                                >
                                    {selectedTask.priority} Priority
                                </Chip>
                            )}
                        </div>
                    </div>
                </div>

                {/* Hours Summary */}
                <div className={`p-4 rounded-xl border ${styles.section}`}>
                    <h4 className={`text-sm font-semibold mb-3 ${styles.text} flex items-center gap-2`}>
                        <Timer className="w-4 h-4" style={{ color: primaryColor }} />
                        Time Summary
                    </h4>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        <div className="text-center p-2 rounded-lg bg-blue-500/10 dark:bg-blue-500/20">
                            <p className="text-2xl font-bold text-blue-600 dark:text-blue-400">{taskHours.task.toFixed(1)}h</p>
                            <p className={`text-xs ${styles.textMuted} uppercase tracking-wider`}>Drafting</p>
                        </div>
                        <div className="text-center p-2 rounded-lg bg-purple-500/10 dark:bg-purple-500/20">
                            <p className="text-2xl font-bold text-purple-600 dark:text-purple-400">{taskHours.qc.toFixed(1)}h</p>
                            <p className={`text-xs ${styles.textMuted} uppercase tracking-wider`}>Quality</p>
                        </div>
                        <div className="text-center p-2 rounded-lg border border-dashed border-gray-300 dark:border-gray-700">
                            <p className={`text-2xl font-bold ${styles.text}`}>{taskHours.total.toFixed(1)}h</p>
                            <p className={`text-xs ${styles.textMuted} uppercase tracking-wider`}>Total Computed</p>
                        </div>
                        <div className="text-center p-2 rounded-lg border border-gray-100 dark:border-white/5">
                            <p className={`text-2xl font-bold ${styles.text}`}>{selectedTask.employee?.length || 0}</p>
                            <p className={`text-xs ${styles.textMuted} uppercase tracking-wider`}>Members</p>
                        </div>
                    </div>
                </div>

                {/* Task Info & Quick Links */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className={`p-4 rounded-xl border ${styles.section}`}>
                        <h4 className={`text-sm font-semibold mb-3 ${styles.text} flex items-center gap-2`}>
                            <FileText className="w-4 h-4" style={{ color: primaryColor }} />
                            Task Information
                        </h4>
                        <div className="space-y-2">
                            <div className="flex justify-between text-sm">
                                <span className={styles.textSecondary}>Order Type</span>
                                <span className={`font-medium ${styles.text}`}>{selectedTask.orderType || "N/A"}</span>
                            </div>
                            <Divider className="my-1" />
                            <div className="flex justify-between text-sm">
                                <span className={styles.textSecondary}>Task Type</span>
                                <span className={`font-medium ${styles.text}`}>
                                    {isRevision ? formatRevisionLabel(selectedTask) : (selectedTask.taskType || "Live")}
                                </span>
                            </div>
                            {isRevision && (
                                <>
                                    <Divider className="my-1" />
                                    <div className="flex justify-between text-sm">
                                        <span className={styles.textSecondary}>Rework Reason</span>
                                        <span
                                            className="font-medium px-2 py-0.5 rounded text-xs"
                                            style={{
                                                backgroundColor: revisionInfo?.bgColor,
                                                color: revisionInfo?.color
                                            }}
                                        >
                                            {revisionInfo?.label}
                                        </span>
                                    </div>
                                </>
                            )}
                            <Divider className="my-1" />
                            <div className="flex justify-between text-sm">
                                <span className={styles.textSecondary}>Assigned</span>
                                <span className={`font-medium ${styles.text}`}>
                                    {selectedTask.assignedDate ? moment(selectedTask.assignedDate).format("MMM DD, YYYY") : "N/A"}
                                </span>
                            </div>
                            {(selectedTask.draftingStatus === "Completed" || selectedTask.status === "Completed") && (
                                <>
                                    <Divider className="my-1" />
                                    <div className="flex justify-between text-sm">
                                        <span className={styles.textSecondary}>Completed</span>
                                        <span className={`font-medium text-green-600 dark:text-green-400`}>
                                            {selectedTask.completionDate
                                                ? moment(selectedTask.completionDate).format("MMM DD, YYYY")
                                                : selectedTask.taskDeliveryDate
                                                    ? moment(selectedTask.taskDeliveryDate).format("MMM DD, YYYY")
                                                    : selectedTask.updatedAt
                                                        ? moment(selectedTask.updatedAt).format("MMM DD, YYYY")
                                                        : "N/A"}
                                        </span>
                                    </div>
                                    <div className="flex justify-between items-center text-sm">
                                        <span className={styles.textSecondary}>Review form</span>
                                        <a href={`/super-admin/task/${selectedTask._id}`} className="text-xs font-semibold text-primary hover:underline" title="Open the task — the review form is under “Review form”">📋 View on task page</a>
                                    </div>
                                </>
                            )}
                        </div>
                    </div>

                    <div className={`p-4 rounded-xl border ${styles.section}`}>
                        <h4 className={`text-sm font-semibold mb-3 ${styles.text} flex items-center gap-2`}>
                            <Link2 className="w-4 h-4" style={{ color: primaryColor }} />
                            Quick Links
                        </h4>
                        <div className="space-y-2">

                            {selectedTask.networkSharePath && (
                                <div className={`flex items-center gap-2 text-sm ${styles.textSecondary}`}>
                                    <FolderKanban className="w-4 h-4" />
                                    <span className="truncate">{selectedTask.networkSharePath}</span>
                                </div>
                            )}
                            {selectedTask.logSheetLink && (
                                <a
                                    href={selectedTask.logSheetLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={`flex items-center gap-2 text-sm ${styles.textSecondary} hover:text-blue-500 transition-colors`}
                                >
                                    <FileText className="w-4 h-4" />
                                    Log Sheet
                                </a>
                            )}
                            {!selectedTask.networkSharePath && !selectedTask.logSheetLink && (
                                <p className={`text-sm ${styles.textMuted}`}>No quick links available</p>
                            )}
                        </div>
                    </div>
                </div>

                {/* Team Members with Hours */}
                {selectedTask.employee && selectedTask.employee.length > 0 && (
                    <div className={`p-4 rounded-xl border ${styles.section}`}>
                        <h4 className={`text-sm font-semibold mb-3 ${styles.text} flex items-center gap-2`}>
                            <Users className="w-4 h-4" style={{ color: primaryColor }} />
                            Team Members ({selectedTask.employee.length})
                            {taskDetailLoading && <Spinner size="sm" color="primary" className="ml-2" />}
                        </h4>

                        {/* Header */}
                        <div className={`grid grid-cols-12 gap-2 mb-2 text-xs ${styles.textMuted} px-2`}>
                            <div className="col-span-4">Member</div>
                            <div className="col-span-2">Role</div>
                            <div className="col-span-2 text-right">Drafting</div>
                            <div className="col-span-2 text-right">Quality</div>
                            <div className="col-span-2 text-right">Total</div>
                        </div>

                        <div className="space-y-2">
                            {selectedTask.employee.map((emp, idx) => {
                                const empHours = getEmployeeHours(emp);
                                const empTotal = empHours.task + empHours.qc;
                                return (
                                    <div
                                        key={idx}
                                        className={`grid grid-cols-12 gap-2 items-center p-2 rounded-lg ${isDark ? "bg-white/5" : "bg-gray-100"}`}
                                    >
                                        <div className="col-span-4 flex items-center gap-2">
                                            <Avatar
                                                size="sm"
                                                name={emp.initial || emp.name?.charAt(0)}
                                                style={{ backgroundColor: emp.color || primaryColor }}
                                                className="flex-shrink-0"
                                            />
                                            <span className={`text-sm font-medium ${styles.text} truncate`}>
                                                {emp.name}
                                            </span>
                                        </div>
                                        <div className={`col-span-2 text-xs ${styles.textSecondary}`}>
                                            {emp.workType || "Member"}
                                        </div>
                                        <div className={`col-span-2 text-sm font-medium text-blue-500 text-right`}>
                                            {empHours.task.toFixed(1)}h
                                        </div>
                                        <div className={`col-span-2 text-sm font-medium text-purple-500 text-right`}>
                                            {empHours.qc.toFixed(1)}h
                                        </div>
                                        <div className={`col-span-2 text-sm font-bold ${styles.text} text-right`}>
                                            {empTotal.toFixed(1)}h
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        {/* Total Row */}
                        <div className={`grid grid-cols-12 gap-2 items-center mt-3 pt-3 border-t ${isDark ? "border-white/10" : "border-gray-200"}`}>
                            <div className={`col-span-6 text-sm font-semibold ${styles.text}`}>Total</div>
                            <div className={`col-span-2 text-sm font-bold text-blue-600 text-right`}>
                                {taskHours.task.toFixed(1)}h
                            </div>
                            <div className={`col-span-2 text-sm font-bold text-purple-600 text-right`}>
                                {taskHours.qc.toFixed(1)}h
                            </div>
                            <div className={`col-span-2 text-sm font-extrabold ${styles.text} text-right`}>
                                {taskHours.total.toFixed(1)}h
                            </div>
                        </div>
                    </div>
                )}

                {/* Notes */}
                {(selectedTask.taskDescription || selectedTask.notes) && (
                    <div className={`p-4 rounded-xl border ${styles.section}`}>
                        <h4 className={`text-sm font-semibold mb-3 ${styles.text} flex items-center gap-2`}>
                            <MessageSquare className="w-4 h-4" style={{ color: primaryColor }} />
                            Notes
                        </h4>
                        <p className={`text-sm ${styles.textSecondary}`}>
                            {selectedTask.taskDescription || selectedTask.notes}
                        </p>
                    </div>
                )}
            </div>
        );
    };

    const allTasks = [...tasks.live, ...tasks.training, ...tasks.revisions, ...tasks.completed];
    const displayTasks = activeTab === "all" ? allTasks :
        activeTab === "live" ? tasks.live :
            activeTab === "training" ? tasks.training :
                activeTab === "revisions" ? tasks.revisions :
                    tasks.completed;

    const getTabCount = (key) => {
        switch (key) {
            case "all": return stats.total;
            case "live": return stats.live;
            case "training": return stats.training;
            case "revisions": return stats.revisions;
            case "completed": return stats.completed;
            default: return 0;
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            size="3xl"
            scrollBehavior="inside"
            classNames={{
                base: styles.modal,
            }}
        >
            <ModalContent>
                <ModalHeader className={`flex items-center gap-3 border-b ${isDark ? "border-white/10" : "border-gray-200"}`}>
                    <div
                        className="p-2 rounded-lg"
                        style={{
                            background: `linear-gradient(135deg, ${primaryColor}, ${currentColors?.secondary ? `hsl(${currentColors.secondary})` : primaryColor})`
                        }}
                    >
                        <FolderKanban className="w-5 h-5 text-white" />
                    </div>
                    <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                            <h2 className={`text-lg font-semibold truncate ${styles.text}`}>
                                {showTaskDetail ? "Task Details" : "Project Details"}
                            </h2>
                            {!showTaskDetail && isLinked && (
                                <Tooltip content={`Linked to: ${linkedNumbers.filter(n => n !== project?.projectNumber).join(', ')}`} placement="right">
                                    <Chip size="sm" color="primary" variant="flat" startContent={<Link2 className="w-3 h-3 ml-1" />}>
                                        Linked
                                    </Chip>
                                </Tooltip>
                            )}
                        </div>
                        <p className={`text-sm truncate ${styles.textSecondary}`}>
                            {project?.projectNumber} • {project?.projectName}
                        </p>
                    </div>
                    {!showTaskDetail && isLinked && canUnlink && (
                        <Button 
                            size="sm" 
                            color="danger" 
                            variant="flat" 
                            onPress={handleUnlink} 
                            isLoading={unlinking}
                            startContent={!unlinking && <Link2 className="w-3 h-3" />}
                        >
                            Unlink
                        </Button>
                    )}
                </ModalHeader>

                <ModalBody className="py-4">
                    {showTaskDetail ? (
                        <TaskDetailView />
                    ) : (
                        <>
                            {/* Project Info Card */}
                            <div className={`p-4 rounded-xl border ${styles.card} mb-4`}>
                                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                    <div>
                                        <p className={`text-xs ${styles.textSecondary}`}>Client</p>
                                        <p className={`font-medium ${styles.text} flex items-center gap-1`}>
                                            <Building2 className="w-4 h-4" />
                                            {project?.clientName || "N/A"}
                                        </p>
                                    </div>
                                    <div>
                                        <p className={`text-xs ${styles.textSecondary}`}>Team</p>
                                        <p className={`font-medium ${styles.text} flex items-center gap-1`}>
                                            <Users className="w-4 h-4" />
                                            {project?.clientDepartment || "N/A"}
                                        </p>
                                    </div>
                                    <div>
                                        <p className={`text-xs ${styles.textSecondary}`}>Order Type</p>
                                        <p className={`font-medium ${styles.text} flex items-center gap-1`}>
                                            <Tag className="w-4 h-4" />
                                            {project?.projectType || "N/A"}
                                        </p>
                                    </div>
                                    <div>
                                        <p className={`text-xs ${styles.textSecondary}`}>Date</p>
                                        <p className={`font-medium ${styles.text} flex items-center gap-1`}>
                                            <Calendar className="w-4 h-4" />
                                            {moment(project?.projectDate).format("MMM DD, YYYY")}
                                        </p>
                                    </div>
                                </div>
                            </div>

                            {/* Clean Tab Design */}
                            <div className={`flex items-center gap-2 p-1 rounded-xl ${isDark ? "bg-white/5" : "bg-gray-100"} mb-4 overflow-x-auto`}>
                                {tabConfig.map(tab => {
                                    const Icon = tab.icon;
                                    const count = getTabCount(tab.key);
                                    const isActive = activeTab === tab.key;

                                    return (
                                        <button
                                            key={tab.key}
                                            onClick={() => setActiveTab(tab.key)}
                                            className={`flex items-center gap-2 px-3 py-2 rounded-lg transition-all whitespace-nowrap ${isActive ? styles.tabActive : styles.tabInactive
                                                }`}
                                        >
                                            <Icon
                                                className="w-4 h-4"
                                                style={{ color: isActive ? tab.color : undefined }}
                                            />
                                            <span className={`text-sm font-medium ${isActive ? styles.text : styles.textSecondary}`}>
                                                {tab.label}
                                            </span>
                                            <span
                                                className={`text-xs px-1.5 py-0.5 rounded-full ${isActive
                                                    ? isDark ? "bg-white/10" : "bg-gray-200"
                                                    : isDark ? "bg-white/5" : "bg-gray-200/50"
                                                    } ${styles.text}`}
                                            >
                                                {count}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>

                            {/* Tasks List */}
                            {loading ? (
                                <div className="flex items-center justify-center py-12">
                                    <Spinner size="lg" color="primary" />
                                </div>
                            ) : displayTasks.length === 0 ? (
                                <div className={`flex flex-col items-center justify-center py-12 ${styles.card} rounded-xl border`}>
                                    <ClipboardCheck className={`w-12 h-12 ${styles.textSecondary} mb-3`} />
                                    <p className={`font-medium ${styles.text}`}>No tasks found</p>
                                    <p className={`text-sm ${styles.textSecondary}`}>
                                        {activeTab === "all"
                                            ? "This project doesn't have any tasks yet"
                                            : activeTab === "revisions"
                                                ? "No revisions for this project"
                                                : `No ${activeTab} tasks`}
                                    </p>
                                </div>
                            ) : (
                                <div className="space-y-2 max-h-[400px] overflow-y-auto">
                                    {displayTasks.map((task) => {
                                        const type = tasks.revisions.includes(task) ? "revision" :
                                            tasks.completed.includes(task) ? "completed" :
                                                tasks.training.includes(task) ? "training" : "live";
                                        return renderTaskCard(task, type);
                                    })}
                                </div>
                            )}
                        </>
                    )}
                </ModalBody>

                <ModalFooter className={`border-t ${isDark ? "border-white/10" : "border-gray-200"}`}>
                    <Button variant="light" onPress={onClose}>
                        Close
                    </Button>
                </ModalFooter>
            </ModalContent>
        </Modal>
    );
};

export default ProjectDetailsModal;
