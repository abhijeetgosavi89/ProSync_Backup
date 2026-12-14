"use client";
import React, { useState, useMemo } from "react";
import PersonAvatar from "@/app/components/people/PersonAvatar";
import moment from "moment";
import {
    flexRender,
    getCoreRowModel,
    getFilteredRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    useReactTable,
} from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
    DropdownMenuCheckboxItem,
    DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
} from "@/components/ui/command";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover";
import { useTeams } from "@/hooks/useTeams";
import { useLinkedProjects } from "@/app/hooks/useLinkedProjects";
import { coordinatorSlotInfo, materialsOf } from "./gantt/ganttTable";

import {
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    ChevronsLeft,
    ChevronsRight,
    MoreHorizontal,
    ArrowUpDown,
    ArrowUp,
    ArrowDown,
    Pencil,
    Trash2,
    CheckCircle,
    History,
    Search,
    Filter,
    Columns,
    SortDesc,
    Check,
    Calendar,
    CheckCircle2,
    ChevronsUpDown,
    MessageCircle,
    Copy,
    Tag,
    AlertTriangle,
} from "lucide-react";
import { format, differenceInCalendarDays, startOfDay, parseISO, isAfter, isValid } from "date-fns";
import { cn } from "@/lib/utils";
import { getISTStartOfToday } from "@/app/utilities/globalFunctions";
import { getTaskHighlight, TASK_HIGHLIGHTS, TaskHighlightLegend } from "./taskHighlight";
import TableRowSkeleton from "./TableRowSkeleton";

// Enhanced Status Badge with better visuals
const StatusBadge = ({ status, type = "status" }) => {
    const config = {
        // Status
        "In Progress": { bg: "bg-blue-100 dark:bg-blue-900/40", text: "text-blue-700 dark:text-blue-300", border: "border-blue-200 dark:border-blue-800" },
        "Pending": { bg: "bg-yellow-100 dark:bg-yellow-900/40", text: "text-yellow-700 dark:text-yellow-300", border: "border-yellow-200 dark:border-yellow-800" },
        "Completed": { bg: "bg-green-100 dark:bg-green-900/40", text: "text-green-700 dark:text-green-300", border: "border-green-200 dark:border-green-800" },
        "On Hold": { bg: "bg-gray-100 dark:bg-gray-700", text: "text-gray-700 dark:text-gray-300", border: "border-gray-200 dark:border-gray-600" },
        // Priority
        "High": { bg: "bg-red-100 dark:bg-red-900/40", text: "text-red-700 dark:text-red-300", border: "border-red-200 dark:border-red-800" },
        "Urgent": { bg: "bg-red-200 dark:bg-red-900/60", text: "text-red-800 dark:text-red-200", border: "border-red-300 dark:border-red-700" },
        "Normal": { bg: "bg-orange-100 dark:bg-orange-900/40", text: "text-orange-700 dark:text-orange-300", border: "border-orange-200 dark:border-orange-800" },
        "Medium": { bg: "bg-yellow-100 dark:bg-yellow-900/40", text: "text-yellow-700 dark:text-yellow-300", border: "border-yellow-200 dark:border-yellow-800" },
        "Low": { bg: "bg-green-100 dark:bg-green-900/40", text: "text-green-700 dark:text-green-300", border: "border-green-200 dark:border-green-800" },
        // Difficulty
        "Complex": { bg: "bg-purple-100 dark:bg-purple-900/40", text: "text-purple-700 dark:text-purple-300", border: "border-purple-200 dark:border-purple-800" },
        "Easy": { bg: "bg-teal-100 dark:bg-teal-900/40", text: "text-teal-700 dark:text-teal-300", border: "border-teal-200 dark:border-teal-800" },
    };

    const style = config[status] || { bg: "bg-gray-100 dark:bg-gray-700", text: "text-gray-600 dark:text-gray-300", border: "border-gray-200 dark:border-gray-600" };

    return (
        <span className={cn(
            "px-2.5 py-1 rounded-full text-[10px] font-semibold border inline-flex items-center gap-1",
            style.bg, style.text, style.border
        )}>
            {status || "N/A"}
        </span>
    );
};

const TaskDataTable = ({
    data = [],
    loading = false,
    reLoad,
    onEdit,
    onDelete,
    onComplete,
    onQuickClone,
    currentUser,
    permissions,
    onViewHistory,
    quickFilter = "all",
    groupByClient = false,
    canEditCompleted = false,

    // Row click handler — opens Task Detail Drawer (separate from full editor)
    onRowClick,

    // API Pagination props
    page = 1,
    onPageChange,
    limit = 100,
    onLimitChange,
    totalCount = 0,
    apiPagination = false,

    // Shared Search State
    searchTerm = "",
    onSearchChange,

    // Consolidated / Compact Density Mode
    compactMode = false,
    // Fill the parent's height (Task Schedule): the rows scroll inside and the pager stays visible.
    // Off = the older fixed 70vh cap, for screens whose parent sizes to its content.
    fillHeight = false,
}) => {
    // every team, disabled ones too: old tasks keep their team and must stay filterable
    const { allTeams: ALL_TEAMS } = useTeams();
    const { getLinkedProjectNumbers } = useLinkedProjects();
    // ✅ Robust IST Today - ensures labels change exactly at midnight in India
    const now = useMemo(() => getISTStartOfToday(), []);
    const [sorting, setSorting] = useState([{ id: "createdAt", desc: true }]);
    const [columnFilters, setColumnFilters] = useState([]);
    const [columnVisibility, setColumnVisibility] = useState({ createdAt: false, comments: false, lifecycleStage: false });
    const [rowSelection, setRowSelection] = useState({});

    // Live update flash state
    const [flashingRowId, setFlashingRowId] = useState(null);

    // Listen for WebSocket updates to trigger row flash
    React.useEffect(() => {
        const handleLiveUpdate = (e) => {
            const taskId = e.detail?.data?._id;
            if (taskId && e.detail?.eventType !== 'task_deleted') {
                setFlashingRowId(taskId);
                setTimeout(() => {
                    setFlashingRowId(null);
                }, 2000);
            }
        };
        window.addEventListener('task-live-update', handleLiveUpdate);
        return () => window.removeEventListener('task-live-update', handleLiveUpdate);
    }, []);

    // Sync local table filter with shared searchTerm
    const globalFilter = searchTerm;
    const setGlobalFilter = (val) => {
        onSearchChange?.(val);
    };

    const [clientPagination, setClientPagination] = useState({ pageIndex: 0, pageSize: 100 });

    // Calculated state for manual pagination
    const pageCount = apiPagination ? Math.ceil(totalCount / limit) : undefined;
    const paginationState = apiPagination
        ? { pageIndex: page - 1, pageSize: limit }
        : clientPagination;

    // Column filter states
    const [statusFilter, setStatusFilter] = useState("all");
    const [priorityFilter, setPriorityFilter] = useState("all");
    const [typeFilter, setTypeFilter] = useState("all");
    const [teamFilter, setTeamFilter] = useState("all");
    const [coordinatorFilter, setCoordinatorFilter] = useState("all");
    const [employeeFilter, setEmployeeFilter] = useState("all");
    const [employeeOpen, setEmployeeOpen] = useState(false);

    // Flatten the department-based structure for the table
    const flatData = useMemo(() => {
        if (!data) return [];
        if (data.length > 0 && data[0].tasks) {
            return data.flatMap(dept => dept.tasks || []);
        }
        return data;
    }, [data]);

    // Get unique filter options
    const filterOptions = useMemo(() => {
        const statuses = new Set();
        const priorities = new Set();
        const types = new Set();
        const teams = new Set();
        const coordinators = new Set();
        const employees = new Set(); // For assigned employees

        flatData.forEach(task => {
            if (task.draftingStatus) statuses.add(task.draftingStatus);
            if (task.priority) priorities.add(task.priority);
            if (task.taskType) types.add(task.taskType);

            // Teams are handled via ALL_TEAMS in return object

            // Collect Coordinators
            if (task.coordinatorsList && Array.isArray(task.coordinatorsList)) {
                task.coordinatorsList.forEach(c => c && coordinators.add(c));
            }

            // Collect Employees
            if (task.employee && Array.isArray(task.employee)) {
                task.employee.forEach(emp => {
                    const name = emp.name || `${emp.firstName} ${emp.lastName}`;
                    if (name && name !== "Unknown Employee") employees.add(name);
                });
            }
        });

        return {
            statuses: Array.from(statuses),
            priorities: Array.from(priorities),
            types: Array.from(types),
            teams: ALL_TEAMS || [],
            coordinators: Array.from(coordinators).sort(),
            employees: Array.from(employees).sort(),
        };
    }, [flatData]);

    // Apply filters (including quickFilter from parent)
    const filteredData = useMemo(() => {
        const now = getISTStartOfToday();

        return flatData.filter(task => {
            // Local filters
            if (statusFilter !== "all" && task.draftingStatus !== statusFilter) return false;
            if (priorityFilter !== "all" && task.priority !== priorityFilter) return false;
            if (typeFilter !== "all" && task.taskType !== typeFilter) return false;

            // Team Filter
            if (teamFilter !== "all") {
                const taskTeams = task.teams || [];
                // Teams are IDs or Objects. Filter is ID.
                const teamIds = taskTeams.map(t => typeof t === 'object' ? t._id : t);
                const hasTeam = teamIds.includes(teamFilter);
                if (!hasTeam) return false;
            }

            // Coordinator Filter
            if (coordinatorFilter !== "all") {
                const coods = task.coordinatorsList || [];
                if (!coods.includes(coordinatorFilter)) return false;
            }

            // Employee Filter
            if (employeeFilter !== "all") {
                const emps = task.employee || [];
                const hasEmp = emps.some(e => (e.name === employeeFilter || `${e.firstName} ${e.lastName}` === employeeFilter));
                if (!hasEmp) return false;
            }

            // Quick filter from parent (card clicks)
            // Backend now handles all quickFilter queries for active tasks when apiPagination is enabled.
            if (!apiPagination && quickFilter !== "all") {
                const dueDate = (task.revisedDueDate || task.dueDateByClient) || task.dueDate;
                const daysLeft = dueDate ? differenceInCalendarDays(new Date(dueDate), now) : null;

                switch (quickFilter) {
                    case "dueToday":
                        if (daysLeft !== 0) return false;
                        break;
                    case "overdue":
                        if (daysLeft === null || daysLeft >= 0) return false;
                        break;
                    case "inProgress":
                        if (task.draftingStatus !== "In Progress") return false;
                        break;
                    case "highPriority":
                        if (task.priority !== "High" && task.priority !== "Urgent") return false;
                        break;
                    case "completed":
                        if (task.draftingStatus !== "Completed") return false;
                        break;
                    default:
                        break;
                }
            }

            return true;
        });
    }, [flatData, statusFilter, priorityFilter, typeFilter, teamFilter, coordinatorFilter, employeeFilter, quickFilter]);

    // ✅ Effect: Enforce sorting by Client when Grouping is enabled
    React.useEffect(() => {
        if (groupByClient) {
            setSorting([{ id: "clientGroup", desc: false }, { id: "createdAt", desc: true }]);
        } else {
            // Optional: restore default sort or leave as is (user might have changed it)
            // setSorting([{ id: "createdAt", desc: true }]);
        }
    }, [groupByClient]);

    const columns = useMemo(
        () => [
            // ✅ Hidden Column for Grouping/Sorting
            {
                id: "clientGroup",
                accessorFn: (row) => row.project?.clientName || "Unknown Client",
                header: "Client",
                enableHiding: true, // Allow hiding
            },
            // ✅ Edit column at the extreme left
            {
                id: "quickEdit",
                header: "",
                cell: ({ row }) => {
                    const task = row.original;
                    const canEdit = permissions?.canEdit;
                    const isCompleted = task.isTaskDelivered === true
                        || task.draftingStatus === "Completed"
                        || task.draftingStatus === "Delivered";
                    const canActOnThis = !isCompleted || canEditCompleted;

                    if (!canEdit || !canActOnThis) return null;

                    return (
                        <div className="flex justify-center" onClick={(e) => e.stopPropagation()}>
                            <TooltipProvider>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            className={cn(
                                                "hover:bg-blue-100 dark:hover:bg-blue-900/40",
                                                compactMode ? "h-6 w-6" : "h-8 w-8"
                                            )}
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                onEdit?.(task);
                                            }}
                                        >
                                            <Pencil className={cn("text-blue-600", compactMode ? "h-3 w-3" : "h-4 w-4")} />
                                        </Button>
                                    </TooltipTrigger>
                                    <TooltipContent>{isCompleted ? "Edit Completed Task" : "Edit Task"}</TooltipContent>
                                </Tooltip>
                            </TooltipProvider>
                        </div>
                    );
                },
            },
            {
                accessorKey: "projectIdentity",
                header: ({ column }) => (
                    <Button
                        variant="ghost"
                        className="-ml-3 h-8 text-xs font-semibold hover:bg-gray-100 dark:hover:bg-gray-700"
                        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
                    >
                        Project
                        {column.getIsSorted() === "asc" ? (
                            <ArrowUp className="ml-2 h-3 w-3" />
                        ) : column.getIsSorted() === "desc" ? (
                            <ArrowDown className="ml-2 h-3 w-3" />
                        ) : (
                            <ArrowUpDown className="ml-2 h-3 w-3 opacity-50" />
                        )}
                    </Button>
                ),
                cell: ({ row }) => {
                    const project = row.original.project;
                    const materials = Array.from(new Set([
                        ...(row.original.materials || []),
                        ...(row.original.comments || []).flatMap(c => {
                            if (c?.materials?.length) return c.materials;
                            const matches = Array.from((c?.text || '').matchAll(/@material\s+([A-Za-z0-9_\-\.]+)/gi));
                            return matches.map(m => m[1]);
                        })
                    ])).filter(Boolean);

                    return (
                        <div className={cn("flex flex-col items-center text-center", compactMode ? "py-0 leading-snug" : "py-1")}>
                            <span className={cn("font-bold text-foreground truncate max-w-[200px]", compactMode ? "text-xs" : "text-sm")} title={project?.projectName}>
                                {project?.projectName || "Unknown Project"}
                            </span>
                            <span className={cn("text-blue-600 dark:text-blue-400 font-medium", compactMode ? "text-[10px]" : "text-xs")}>{project?.projectNumber}</span>
                            {!compactMode && <span className="text-[10px] text-muted-foreground truncate max-w-[200px]">{project?.clientName}</span>}
                            {materials.length > 0 && (
                                <div className="flex flex-wrap items-center justify-center gap-1 mt-1 max-w-[200px]">
                                    {materials.map((mat, idx) => (
                                        <span
                                            key={idx}
                                            className="inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 shadow-2xs"
                                            title={`Material: ${mat}`}
                                        >
                                            <Tag className="w-2.5 h-2.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                            <span className="uppercase">{mat}</span>
                                        </span>
                                    ))}
                                </div>
                            )}
                        </div>
                    );
                },
                sortingFn: (rowA, rowB) => {
                    const nameA = rowA.original.project?.projectName || "";
                    const nameB = rowB.original.project?.projectName || "";
                    return nameA.localeCompare(nameB);
                },
            },
            {
                accessorKey: "createdAt",
                header: "Created At",
                cell: ({ row }) => {
                    return <span className="text-xs text-gray-500">{format(new Date(row.original.createdAt || new Date()), "MM/dd/yyyy")}</span>
                },
            },
            {
                accessorKey: "taskType",
                header: ({ column }) => (
                    <Button
                        variant="ghost"
                        className="h-8 text-xs font-semibold hover:bg-gray-100 dark:hover:bg-gray-700"
                        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
                    >
                        Type
                        <ArrowUpDown className="ml-2 h-3 w-3 opacity-50" />
                    </Button>
                ),
                cell: ({ row }) => {
                    const type = row.getValue("taskType");
                    const revNum = row.original.revisionNumber;
                    const revCategory = row.original.revisionCategory;

                    // Check if this is a revision task
                    if (type === "Revision" || revNum > 0) {
                        // Get category styling
                        const categoryStyles = {
                            "RWK By Co.": {
                                bg: "bg-red-100 dark:bg-red-900/40",
                                text: "text-red-700 dark:text-red-300",
                                label: "RWK by CO"
                            },
                            "RWK By Client": {
                                bg: "bg-amber-100 dark:bg-amber-900/40",
                                text: "text-amber-700 dark:text-amber-300",
                                label: "RWK by Client"
                            },
                            "RWK By Designer": {
                                bg: "bg-purple-100 dark:bg-purple-900/40",
                                text: "text-purple-700 dark:text-purple-300",
                                label: "RWK by Designer"
                            }
                        };

                        const style = categoryStyles[revCategory] || {
                            bg: "bg-gray-100 dark:bg-gray-700",
                            text: "text-gray-700 dark:text-gray-300",
                            label: "Revision"
                        };

                        return (
                            <div className="flex flex-col items-center gap-0.5">
                                <span className={cn(
                                    "px-2 py-0.5 rounded text-[11px] font-semibold",
                                    style.bg, style.text
                                )}>
                                    Rev{revNum || 1}
                                </span>
                                {revCategory && (
                                    <span className={cn("text-[9px] font-medium", style.text)}>
                                        {style.label}
                                    </span>
                                )}
                            </div>
                        );
                    }

                    return (
                        <div className="flex justify-center">
                            <Badge variant="outline" className="text-xs font-medium">
                                {type || "N/A"}
                            </Badge>
                        </div>
                    );
                },
            },
            {
                accessorKey: "priority",
                header: ({ column }) => (
                    <Button
                        variant="ghost"
                        className="h-8 text-xs font-semibold hover:bg-gray-100 dark:hover:bg-gray-700"
                        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
                    >
                        Priority
                        <ArrowUpDown className="ml-2 h-3 w-3 opacity-50" />
                    </Button>
                ),
                cell: ({ row }) => <div className="flex justify-center"><StatusBadge status={row.getValue("priority")} type="priority" /></div>,
            },
            {
                accessorKey: "draftingStatus",
                header: ({ column }) => (
                    <Button
                        variant="ghost"
                        className="h-8 text-xs font-semibold hover:bg-gray-100 dark:hover:bg-gray-700"
                        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
                    >
                        Status
                        <ArrowUpDown className="ml-2 h-3 w-3 opacity-50" />
                    </Button>
                ),
                cell: ({ row }) => <div className="flex justify-center"><StatusBadge status={row.getValue("draftingStatus")} type="status" /></div>,
            },
            {
                accessorKey: "orderType",
                header: ({ column }) => (
                    <Button
                        variant="ghost"
                        className="h-8 text-xs font-semibold hover:bg-gray-100 dark:hover:bg-gray-700"
                        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
                    >
                        Order Type
                        <ArrowUpDown className="ml-2 h-3 w-3 opacity-50" />
                    </Button>
                ),
                cell: ({ row }) => {
                    const orderTypes = row.original.project?.orderType || row.original.orderType;

                    if (!orderTypes || (Array.isArray(orderTypes) && orderTypes.length === 0)) {
                        return <span className="text-xs text-muted-foreground">-</span>;
                    }

                    // Handle both array and string cases seamlessly
                    const typeArray = Array.isArray(orderTypes) ? orderTypes : [orderTypes];
                    const displayTypes = typeArray.slice(0, 2); // Show first 2 max
                    const remaining = typeArray.length - 2;

                    return (
                        <div className="flex flex-wrap gap-1 justify-center">
                            {displayTypes.map((type, idx) => (
                                <Badge key={idx} variant="secondary" className="text-[10px] px-1.5 py-0 whitespace-nowrap bg-blue-50 text-blue-700 hover:bg-blue-100 dark:bg-blue-900/30 dark:text-blue-300 border border-blue-200 dark:border-blue-800 font-medium">
                                    {type}
                                </Badge>
                            ))}
                            {remaining > 0 && (
                                <TooltipProvider>
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <Badge variant="outline" className="text-[10px] px-1.5 py-0 cursor-help">
                                                +{remaining}
                                            </Badge>
                                        </TooltipTrigger>
                                        <TooltipContent className="text-xs">
                                            {typeArray.join(", ")}
                                        </TooltipContent>
                                    </Tooltip>
                                </TooltipProvider>
                            )}
                        </div>
                    );
                }
            },
            {
                accessorKey: "timelines",
                header: ({ column }) => (
                    <Button
                        variant="ghost"
                        className="h-8 text-xs font-semibold hover:bg-gray-100 dark:hover:bg-gray-700"
                        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
                    >
                        Timeline
                        <ArrowUpDown className="ml-2 h-3 w-3 opacity-50" />
                    </Button>
                ),
                sortingFn: (rowA, rowB) => {
                    // Sort by Due Date, then Assigned Date
                    const dateA = (rowA.original.revisedDueDate || rowA.original.dueDateByClient) || rowA.original.dueDate || rowA.original.assignedDate || 0;
                    const dateB = (rowB.original.revisedDueDate || rowB.original.dueDateByClient) || rowB.original.dueDate || rowB.original.assignedDate || 0;
                    return new Date(dateA) - new Date(dateB);
                },
                cell: ({ row }) => {
                    const status = row.original.draftingStatus;
                    const assigned = row.original.assignedDate;
                    // Critical: if completed, use taskDeliveryDate or updatedAt as "end date"
                    // If no client due date, use this as the effective due date for display
                    const isCompleted = status === "Completed" || status === "Delivered";

                    let effectiveDueDate = (row.original.revisedDueDate || row.original.dueDateByClient) ? new Date((row.original.revisedDueDate || row.original.dueDateByClient)) : row.original.dueDate ? new Date(row.original.dueDate) : null;
                    if (effectiveDueDate && !isValid(effectiveDueDate)) effectiveDueDate = null;

                    const completedDateRaw = row.original.completedAt || row.original.updatedAt;
                    const completedDate = completedDateRaw ? new Date(completedDateRaw) : null;
                    const validCompletedDate = completedDate && isValid(completedDate) ? completedDate : null;

                    // NOTE: Due Date stays as-is (null = N/A) even when completed.
                    // completedAt is shown separately as the "Completed" date.

                    const today = new Date();
                    today.setHours(0, 0, 0, 0);

                    // Logic for "Not Set"
                    // If not completed and no due date -> "N/A"
                    if (!effectiveDueDate && !isCompleted) {
                        const assignedText = assigned ? format(new Date(assigned), "MM/dd/yyyy") : "N/A";

                        if (compactMode) {
                            return (
                                <div className="flex items-center justify-center gap-1 text-[10px] py-0 text-muted-foreground">
                                    <span>{assignedText}</span>
                                    <span className="text-gray-400">→</span>
                                    <span className="italic">N/A</span>
                                </div>
                            );
                        }

                        return (
                            <div className="flex flex-col text-[11px] gap-1 py-1 min-w-[120px]">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-muted-foreground font-medium">Assign Date</span>
                                    <span className="text-foreground font-semibold">{assignedText}</span>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-muted-foreground font-medium">Due Date</span>
                                    <span className="text-gray-400 italic font-medium">N/A</span>
                                </div>
                            </div>
                        );
                    }

                    // Calculate days left
                    // If completed, we shouldn't show "Overdue" relative to today, but maybe relative to when it was due?
                    // Request implies just showing "Completed: [Date]" in green
                    const dueText = effectiveDueDate ? format(effectiveDueDate, "MM/dd/yyyy") : "No Due Date";
                    const assignedText = assigned ? format(new Date(assigned), "MM/dd/yyyy") : "N/A";

                    if (isCompleted) {
                        const completedText = validCompletedDate ? format(validCompletedDate, "MM/dd/yyyy") : "N/A";

                        let completedColor = "text-foreground font-semibold";
                        if (effectiveDueDate && validCompletedDate) {
                            const compStr = format(validCompletedDate, "yyyy-MM-dd");
                            const dueStr = format(effectiveDueDate, "yyyy-MM-dd");
                            if (compStr < dueStr) {
                                completedColor = "text-green-600 dark:text-green-400 font-semibold";
                            } else if (compStr > dueStr) {
                                completedColor = "text-red-600 dark:text-red-400 font-bold";
                            }
                        }

                        if (compactMode) {
                            return (
                                <div className="flex flex-col items-center justify-center text-[10px] py-0 leading-tight">
                                    <div className="flex items-center gap-1">
                                        <span className="text-muted-foreground">{assignedText}</span>
                                        <span className="text-gray-400">→</span>
                                        <span className={effectiveDueDate ? "text-foreground font-medium" : "text-gray-400 italic"}>
                                            {effectiveDueDate ? format(effectiveDueDate, "MM/dd/yyyy") : "N/A"}
                                        </span>
                                    </div>
                                    <span className={cn("text-[9px]", completedColor)}>Done: {completedText}</span>
                                </div>
                            );
                        }

                        return (
                            <div className="flex flex-col text-[11px] gap-1 py-1 min-w-[120px]">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-muted-foreground font-medium">Assign Date</span>
                                    <span className="text-foreground font-semibold">{assignedText}</span>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-muted-foreground font-medium">Due Date</span>
                                    <span className={effectiveDueDate ? "text-foreground font-semibold" : "text-gray-400 italic"}>
                                        {effectiveDueDate ? format(effectiveDueDate, "MM/dd/yyyy") : "N/A"}
                                    </span>
                                </div>
                                <div className="flex items-center justify-between gap-2 mt-0.5">
                                    <span className="text-muted-foreground font-medium">Completed</span>
                                    <span className={completedColor}>{completedText}</span>
                                </div>
                            </div>
                        );
                    }

                    const todayAtStart = startOfDay(today);
                    const daysLeft = effectiveDueDate ? differenceInCalendarDays(effectiveDueDate, todayAtStart) : null;

                    let dateColor = "text-gray-700 dark:text-gray-300";
                    let dateText = effectiveDueDate ? format(effectiveDueDate, "MM/dd/yyyy") : "N/A";

                    if (effectiveDueDate) {
                        if (daysLeft < 0) {
                            dateColor = "text-red-600 dark:text-red-400 font-bold";
                        } else if (daysLeft === 0) {
                            dateColor = "text-amber-600 dark:text-amber-400 font-bold";
                        } else if (daysLeft <= 2) {
                            dateColor = "text-orange-600 dark:text-orange-400 font-bold";
                        } else {
                            dateColor = "text-foreground font-semibold";
                        }
                    }

                    if (compactMode) {
                        return (
                            <div className="flex items-center justify-center gap-1 text-[10px] py-0">
                                <span className="text-muted-foreground">{assignedText}</span>
                                <span className="text-gray-400">→</span>
                                <span className={cn(dateColor, !effectiveDueDate && "italic font-normal")}>
                                    {dateText}
                                </span>
                            </div>
                        );
                    }

                    return (
                        <div className="flex flex-col text-[11px] gap-1 py-1 min-w-[120px]">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-muted-foreground font-medium">Assign Date</span>
                                <span className="text-foreground font-semibold">{assignedText}</span>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-muted-foreground font-medium">Due Date</span>
                                <span className={cn(dateColor, !effectiveDueDate && "italic font-normal")}>
                                    {dateText}
                                </span>
                            </div>
                        </div>
                    );
                },
            },
            // ── Lifecycle Stage Column with rich hover tooltip ──
            {
                accessorKey: "lifecycleStage",
                header: ({ column }) => (
                    <Button
                        variant="ghost"
                        className="h-8 text-xs font-semibold hover:bg-gray-100 dark:hover:bg-gray-700"
                        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
                    >
                        Stage
                        <ArrowUpDown className="ml-2 h-3 w-3 opacity-50" />
                    </Button>
                ),
                sortingFn: (rowA, rowB) => {
                    return (rowA.original.taskLifecycleStage?.stage || 0) - (rowB.original.taskLifecycleStage?.stage || 0);
                },
                cell: ({ row }) => {
                    const stage = row.original.taskLifecycleStage?.stage || 1;
                    const stageLabels = {
                        1: { label: "Assigned", short: "ASN", color: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300", pct: 0 },
                        2: { label: "In Progress", short: "WIP", color: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300", pct: 15 },
                        3: { label: "Review 1", short: "R1", color: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300", pct: 40 },
                        4: { label: "QC Review", short: "QC", color: "bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300", pct: 60 },
                        5: { label: "QC Complete", short: "QCD", color: "bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300", pct: 75 },
                        6: { label: "Final Review", short: "FIN", color: "bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300", pct: 95 },
                        7: { label: "Delivered", short: "DEL", color: "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300", pct: 100 },
                    };
                    const info = stageLabels[stage] || stageLabels[1];
                    const employees = row.original.employee || [];
                    const totalHours = (row.original.draftingHours || 0) + (row.original.qcHours || 0);
                    const enteredAt = row.original.taskLifecycleStage?.enteredAt;
                    let timeInStage = "";
                    if (enteredAt) {
                        const diff = Date.now() - new Date(enteredAt).getTime();
                        const days = Math.floor(diff / (1000 * 60 * 60 * 24));
                        const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
                        timeInStage = days > 0 ? `${days}d ${hours}h` : `${hours}h`;
                    }
                    return (
                        <TooltipProvider>
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold cursor-default ${info.color}`}>
                                        {info.short}
                                        <span className="text-[9px] opacity-70">{info.pct}%</span>
                                    </span>
                                </TooltipTrigger>
                                <TooltipContent side="left" className="max-w-[280px] p-3">
                                    <div className="space-y-2 text-xs">
                                        <div className="font-semibold text-sm">Stage {stage}/7: {info.label}</div>
                                        <div className="w-full h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                                            <div className="h-full bg-primary rounded-full" style={{ width: `${info.pct}%` }} />
                                        </div>
                                        {timeInStage && (
                                            <div className="text-muted-foreground">⏱ In this stage: {timeInStage}</div>
                                        )}
                                        <div className="text-muted-foreground">📊 Hours logged: {totalHours}h</div>
                                        {employees.length > 0 && (
                                            <div>
                                                <span className="text-muted-foreground">👥 Team:</span>
                                                <div className="flex flex-wrap gap-1 mt-1">
                                                    {employees.slice(0, 5).map((emp, i) => (
                                                        <span key={i} className="inline-block px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-[10px]">
                                                            {emp.name?.split(' ')[0]} {emp.workType ? `(${emp.workType})` : ''}
                                                        </span>
                                                    ))}
                                                    {employees.length > 5 && <span className="text-[10px] text-muted-foreground">+{employees.length - 5} more</span>}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </TooltipContent>
                            </Tooltip>
                        </TooltipProvider>
                    );
                },
            },
            {
                accessorKey: "team",
                header: ({ column }) => (
                    <Button
                        variant="ghost"
                        className="h-8 text-xs font-semibold hover:bg-gray-100 dark:hover:bg-gray-700"
                        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
                    >
                        Team
                        <ArrowUpDown className="ml-2 h-3 w-3 opacity-50" />
                    </Button>
                ),
                sortingFn: (rowA, rowB) => {
                    // Sort by number of members for now, or could sort by name of first member
                    return (rowA.original.employee?.length || 0) - (rowB.original.employee?.length || 0);
                },
                cell: ({ row }) => {
                    const employees = row.original.employee || [];
                    const maxAvatars = compactMode ? 2 : 3;
                    const avatarSize = compactMode ? "h-6 w-6 text-[9px]" : "h-7 w-7 text-[10px]";
                    return (
                        <TooltipProvider>
                            <div className={cn("flex -space-x-2 overflow-hidden justify-center items-center h-full", compactMode ? "min-h-[24px]" : "min-h-[32px]")}>
                                {employees.slice(0, maxAvatars).map((emp, i) => (
                                    <Tooltip key={i}>
                                        <TooltipTrigger asChild>
                                            <span className="inline-flex cursor-default hover:z-10 hover:scale-125 transition-transform">
                                                <PersonAvatar person={emp} size={compactMode ? 24 : 28} ring title="" />
                                            </span>
                                        </TooltipTrigger>
                                        <TooltipContent>{emp.name || "Team Member"}</TooltipContent>
                                    </Tooltip>
                                ))}
                                {employees.length > maxAvatars && (
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <div className={cn("inline-flex rounded-full ring-2 ring-background bg-gray-200 dark:bg-gray-600 items-center justify-center text-gray-600 dark:text-gray-300 font-bold cursor-default", avatarSize)}>
                                                +{employees.length - maxAvatars}
                                            </div>
                                        </TooltipTrigger>
                                        <TooltipContent>
                                            {employees.slice(maxAvatars).map(e => e.name).join(", ")}
                                        </TooltipContent>
                                    </Tooltip>
                                )}
                            </div>
                        </TooltipProvider>
                    );
                },
            },
            {
                accessorKey: "coordinators",
                header: ({ column }) => (
                    <Button
                        variant="ghost"
                        className="h-8 text-xs font-semibold hover:bg-gray-100 dark:hover:bg-gray-700"
                        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
                    >
                        Coordinators
                        <ArrowUpDown className="ml-2 h-3 w-3 opacity-50" />
                    </Button>
                ),
                sortingFn: (rowA, rowB) => {
                    const nameA = (coordinatorSlotInfo(rowA.original, 1).name || coordinatorSlotInfo(rowA.original, 2).name || "").toLowerCase();
                    const nameB = (coordinatorSlotInfo(rowB.original, 1).name || coordinatorSlotInfo(rowB.original, 2).name || "").toLowerCase();
                    return nameA.localeCompare(nameB);
                },
                cell: ({ row }) => {
                    const c1 = coordinatorSlotInfo(row.original, 1);
                    const c2 = coordinatorSlotInfo(row.original, 2);
                    const items = [c1, c2].filter((c) => c.name);
                    if (items.length === 0) return <span className="text-xs text-muted-foreground">-</span>;
                    return (
                        <div className="flex flex-col gap-1 text-xs items-center">
                            {items.map((c, i) => (
                                <span
                                    key={i}
                                    className={cn(
                                        "inline-flex items-center gap-1 font-medium",
                                        c.missing ? "text-amber-700 dark:text-amber-300" : "text-gray-700 dark:text-gray-300"
                                    )}
                                    title={c.missing ? `${c.name} is not added in ProSync yet — please add this coordinator in Client → Coordinator` : c.name}
                                >
                                    {c.missing && <AlertTriangle className="w-3 h-3 text-amber-500 shrink-0" />}
                                    <span>{c.name}</span>
                                </span>
                            ))}
                        </div>
                    );
                },
            },
            {
                accessorKey: "materials",
                header: ({ column }) => (
                    <Button
                        variant="ghost"
                        className="h-8 text-xs font-semibold hover:bg-gray-100 dark:hover:bg-gray-700"
                        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
                    >
                        Materials
                        <ArrowUpDown className="ml-2 h-3 w-3 opacity-50" />
                    </Button>
                ),
                sortingFn: (rowA, rowB) => {
                    const a = materialsOf(rowA.original).join(", ").toLowerCase();
                    const b = materialsOf(rowB.original).join(", ").toLowerCase();
                    return a.localeCompare(b);
                },
                cell: ({ row }) => {
                    const mats = materialsOf(row.original);
                    if (!mats.length) return <span className="text-xs text-muted-foreground">-</span>;
                    const shown = mats.slice(0, 2);
                    const more = mats.length - shown.length;
                    return (
                        <div className="flex flex-wrap items-center justify-center gap-1 max-w-[180px]" title={mats.map((m) => `@material ${m}`).join("\n")}>
                            {shown.map((mat, idx) => (
                                <span
                                    key={idx}
                                    className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60"
                                >
                                    <Tag className="w-2.5 h-2.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                    <span className="uppercase">{mat}</span>
                                </span>
                            ))}
                            {more > 0 && (
                                <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">+{more}</span>
                            )}
                        </div>
                    );
                },
            },
            {
                accessorKey: "metrics",
                header: ({ column }) => (
                    <Button
                        variant="ghost"
                        className="h-8 text-xs font-semibold hover:bg-gray-100 dark:hover:bg-gray-700"
                        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
                    >
                        Task Hours
                        <ArrowUpDown className="ml-2 h-3 w-3 opacity-50" />
                    </Button>
                ),
                sortingFn: (rowA, rowB) => {
                    // Sort by total hours
                    const hoursA = (rowA.original.draftingHours || 0) + (rowA.original.qcHours || 0);
                    const hoursB = (rowB.original.draftingHours || 0) + (rowB.original.qcHours || 0);
                    return hoursA - hoursB;
                },
                cell: ({ row }) => {
                    const hours = (row.original.draftingHours || 0) + (row.original.qcHours || 0);
                    const errors = row.original.totalErrorCount || 0;
                    return (
                        <div className="flex gap-1.5 text-xs justify-center items-center">
                            <TooltipProvider>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <span className={cn(
                                            "bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 rounded font-medium cursor-default",
                                            compactMode ? "px-1.5 py-0.5 text-[11px]" : "px-2 py-1 rounded-md"
                                        )}>
                                            {hours}h
                                        </span>
                                    </TooltipTrigger>
                                    <TooltipContent>Total Hours Logged</TooltipContent>
                                </Tooltip>
                            </TooltipProvider>
                            {errors > 0 ? (
                                <TooltipProvider>
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <span className={cn(
                                                "bg-red-100 dark:bg-red-900/40 text-red-600 dark:text-red-400 rounded font-bold cursor-default",
                                                compactMode ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-1 rounded-md"
                                            )}>
                                                {errors} err
                                            </span>
                                        </TooltipTrigger>
                                        <TooltipContent>QC Errors Found</TooltipContent>
                                    </Tooltip>
                                </TooltipProvider>
                            ) : (
                                <span className={cn("text-green-500", compactMode ? "px-1 text-xs" : "px-2 py-1")}>✔</span>
                            )}
                        </div>
                    );
                },
            },
            // Comments Column - Shows latest comment with hover tooltip
            {
                accessorKey: "comments",
                header: () => (
                    <div className="flex items-center gap-1 text-xs font-semibold">
                        <MessageCircle className="h-3 w-3" />
                        Comments
                    </div>
                ),
                cell: ({ row }) => {
                    const comments = row.original.comments || [];
                    const latestComment = comments[0];

                    if (!latestComment) {
                        return (
                            <span className="text-xs text-muted-foreground italic">
                                No comments
                            </span>
                        );
                    }

                    // Format timestamp
                    let timeAgo = "";
                    try {
                        const commentDate = new Date(latestComment.createdAt);
                        const diffMs = Date.now() - commentDate.getTime();
                        const diffMins = Math.floor(diffMs / 60000);
                        const diffHours = Math.floor(diffMins / 60);
                        const diffDays = Math.floor(diffHours / 24);

                        if (diffMins < 60) timeAgo = `${diffMins}m ago`;
                        else if (diffHours < 24) timeAgo = `${diffHours}h ago`;
                        else timeAgo = `${diffDays}d ago`;
                    } catch (e) { timeAgo = "Recently"; }

                    return (
                        <TooltipProvider>
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <div className="flex items-center gap-2 max-w-[180px] cursor-pointer group">
                                        <div className="flex-shrink-0 w-6 h-6 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center">
                                            <MessageCircle className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="text-xs text-foreground truncate group-hover:text-blue-600 transition-colors">
                                                {latestComment.text}
                                            </p>
                                            <p className="text-[10px] text-muted-foreground">
                                                {latestComment.userName?.split(' ')[0]} • {timeAgo}
                                            </p>
                                        </div>
                                        {comments.length > 1 && (
                                            <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                                                +{comments.length - 1}
                                            </Badge>
                                        )}
                                    </div>
                                </TooltipTrigger>
                                <TooltipContent side="left" className="max-w-[300px] p-3">
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="font-medium text-sm">{latestComment.userName}</span>
                                            <span className="text-[10px] text-muted-foreground">
                                                {latestComment.createdAt ? format(new Date(latestComment.createdAt), "MMM dd, yyyy 'at' h:mm a") : timeAgo}
                                            </span>
                                        </div>
                                        <p className="text-sm whitespace-pre-wrap">{latestComment.text}</p>
                                        {comments.length > 1 && (
                                            <p className="text-[10px] text-blue-500 pt-1 border-t border-border">
                                                Click to view all {comments.length} comments
                                            </p>
                                        )}
                                    </div>
                                </TooltipContent>
                            </Tooltip>
                        </TooltipProvider>
                    );
                },
            },
            {
                id: "actions",
                header: "",
                cell: ({ row }) => {
                    const task = row.original;
                    const canEdit = permissions?.canEdit;
                    const canDelete = permissions?.canDelete;

                    // A task is considered completed/delivered and locked by default
                    const isCompleted = task.isTaskDelivered === true
                        || task.draftingStatus === "Completed"
                        || task.draftingStatus === "Delivered";

                    // The button should show if: (not completed) OR (completed AND whitelisted user)
                    const canActOnThis = !isCompleted || canEditCompleted;

                    if (!canEdit && !canDelete) return null;

                    return (
                        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                            {canEdit && canActOnThis && (
                                <TooltipProvider>
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-8 w-8 hover:bg-blue-100 dark:hover:bg-blue-900/40"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    onEdit?.(task);
                                                }}
                                            >
                                                <Pencil className="h-4 w-4 text-blue-600" />
                                            </Button>
                                        </TooltipTrigger>
                                        <TooltipContent>{isCompleted ? "Edit Completed Task" : "Edit Task"}</TooltipContent>
                                    </Tooltip>
                                </TooltipProvider>
                            )}

                            <TooltipProvider>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            className="h-8 w-8 hover:bg-purple-100 dark:hover:bg-purple-900/40"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                onViewHistory?.(task);
                                            }}
                                        >
                                            <History className="h-4 w-4 text-purple-600" />
                                        </Button>
                                    </TooltipTrigger>
                                    <TooltipContent>View History</TooltipContent>
                                </Tooltip>
                            </TooltipProvider>

                            {/* Quick Clone - Show for completed tasks */}
                            {canEdit && isCompleted && onQuickClone && (
                                <TooltipProvider>
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-8 w-8 hover:bg-cyan-100 dark:hover:bg-cyan-900/40"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    onQuickClone?.(task);
                                                }}
                                            >
                                                <Copy className="h-4 w-4 text-cyan-600" />
                                            </Button>
                                        </TooltipTrigger>
                                        <TooltipContent>Quick Clone</TooltipContent>
                                    </Tooltip>
                                </TooltipProvider>
                            )}

                            {canDelete && canActOnThis && (
                                <TooltipProvider>
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className={`h-8 w-8 ${isCompleted ? "hover:bg-orange-100 dark:hover:bg-orange-900/40" : "hover:bg-red-100 dark:hover:bg-red-900/40"}`}
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    onDelete?.(task);
                                                }}
                                            >
                                                <Trash2 className={`h-4 w-4 ${isCompleted ? "text-orange-600" : "text-red-600"}`} />
                                            </Button>
                                        </TooltipTrigger>
                                        <TooltipContent>{isCompleted ? "Delete Completed Task" : "Delete Task"}</TooltipContent>
                                    </Tooltip>
                                </TooltipProvider>
                            )}
                        </div>
                    );
                },
            },
        ],
        [permissions, onEdit, onDelete, onComplete, onViewHistory, onQuickClone, compactMode]
    );

    const table = useReactTable({
        data: filteredData,
        columns,
        onSortingChange: setSorting,
        onColumnFiltersChange: setColumnFilters,
        getCoreRowModel: getCoreRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        getSortedRowModel: getSortedRowModel(),
        getFilteredRowModel: getFilteredRowModel(),
        onColumnVisibilityChange: setColumnVisibility,
        onRowSelectionChange: setRowSelection,
        onGlobalFilterChange: setGlobalFilter,
        manualFiltering: apiPagination, // Ensure server-side search results aren't filtered again on client

        // Manual Pagination support
        manualPagination: apiPagination,
        pageCount: pageCount,
        onPaginationChange: (updater) => {
            if (apiPagination) {
                if (!onPageChange) return;
                const nextPagination = typeof updater === 'function'
                    ? updater({
                        pageIndex: page - 1,
                        pageSize: limit
                    })
                    : updater;

                onPageChange(nextPagination.pageIndex + 1);
                if (onLimitChange) {
                    onLimitChange(nextPagination.pageSize);
                }
                return;
            }

            setClientPagination((previousPagination) =>
                typeof updater === 'function' ? updater(previousPagination) : updater
            );
        },

        globalFilterFn: (row, columnId, filterValue) => {
            if (!filterValue) return true;
            const search = filterValue.trim().toLowerCase();
            if (!search) return true;

            const project = row.original.project;
            const isMatch = (str) => str?.toLowerCase().includes(search);

            // QuickBase task number: "16353", "#16353" or "QB 16353" (a task's own taskNo, or its linked QuickBase record)
            const qbText = String(row.original.taskNo ?? row.original.qb?.rid ?? "");
            const qbDigits = search.replace(/^(?:qb\s*)?(?:task\s*)?(?:no\.?\s*)?#?\s*/i, "");
            if (qbText && qbDigits && /^\d+$/.test(qbDigits) && qbText.includes(qbDigits)) return true;

            // Check if search matches any linked projects
            const projectNumber = project?.projectNumber || "";
            const allLinkedNumbers = getLinkedProjectNumbers(projectNumber);
            const matchesLinkedProject = allLinkedNumbers.some(isMatch);

            // Teams Search (support both emp.name and firstName lastName)
            const teams = row.original.employee || [];
            const hasTeamMatch = teams.some(emp =>
                isMatch(emp.name) ||
                isMatch(`${emp.firstName || ''} ${emp.lastName || ''}`.trim())
            );

            // Coordinators Search
            const coordinators = row.original.coordinatorsList || [];
            const hasCoordinatorMatch = coordinators.some(isMatch);

            // Material Tags and Comments Search (@material support)
            const cleanMaterialSearch = search.replace(/^@material\s*/i, '').trim();
            const taskMaterials = row.original.materials || [];
            const hasMaterialTagMatch = taskMaterials.some(m =>
                isMatch(m) || (cleanMaterialSearch && m?.toLowerCase().includes(cleanMaterialSearch))
            );

            const comments = row.original.comments || [];
            const hasCommentMatch = comments.some(c => {
                if (!c) return false;
                const textMatch = isMatch(c.text) || (cleanMaterialSearch && c.text?.toLowerCase().includes(cleanMaterialSearch));
                const commentMatMatch = (c.materials || []).some(m =>
                    isMatch(m) || (cleanMaterialSearch && m?.toLowerCase().includes(cleanMaterialSearch))
                );
                return textMatch || commentMatMatch;
            });

            return (
                isMatch(project?.projectName) ||
                matchesLinkedProject ||
                isMatch(project?.clientName) ||
                isMatch(row.original.taskType) ||
                hasTeamMatch ||
                hasCoordinatorMatch ||
                hasMaterialTagMatch ||
                hasCommentMatch
            );
        },
        state: {
            sorting,
            columnFilters,
            columnVisibility: { ...columnVisibility, clientGroup: false }, // Hide clientGroup column
            rowSelection,
            globalFilter,
            pagination: paginationState,
        },
    });

    const clientStatsMap = useMemo(() => {
        if (!groupByClient) return new Map();
        const statsByClient = new Map();
        const allFilteredSortedRows = table.getSortedRowModel().rows;
        const now = startOfDay(new Date());

        allFilteredSortedRows.forEach((row) => {
            const clientName = row.getValue("clientGroup");
            const task = row.original;

            if (!statsByClient.has(clientName)) {
                statsByClient.set(clientName, {
                    total: 0,
                    inProgress: 0,
                    notStarted: 0,
                    onHold: 0,
                    dueToday: 0,
                    highPriority: 0,
                    overdue: 0,
                    completed: 0
                });
            }

            const s = statsByClient.get(clientName);
            s.total++;

            const status = task.draftingStatus;
            if (status === "In Progress") s.inProgress++;
            else if (status === "Not Started") s.notStarted++;
            else if (status === "On Hold") s.onHold++;
            else if (status === "Completed" || status === "Delivered") s.completed++;

            if (task.priority === "High" || task.priority === "Urgent") s.highPriority++;

            const dueDate = (task.revisedDueDate || task.dueDateByClient) || task.dueDate;
            if (dueDate) {
                const daysLeft = differenceInCalendarDays(new Date(dueDate), now);
                if (daysLeft === 0) s.dueToday++;
                if (daysLeft < 0) s.overdue++;
            }
        });

        return statsByClient;
    }, [groupByClient, filteredData.length, sorting, globalFilter, columnFilters]);

    React.useEffect(() => {
        if (apiPagination) return;
        const totalPages = table.getPageCount();
        const currentPage = table.getState().pagination.pageIndex;
        // Only correct an out-of-bounds page index — never touch valid state.
        // `table` is intentionally omitted from deps: it changes reference every render
        // and including it would cause an infinite re-render loop.
        if (totalPages > 0 && currentPage >= totalPages) {
            table.setPageIndex(Math.max(0, totalPages - 1));
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [apiPagination, filteredData.length]);

    // === VIRTUAL SCROLLING LOGIC ===
    const parentRef = React.useRef(null);

    // Flatten rows and group headers into a single virtualizable list
    const paginatedRows = table.getPaginationRowModel().rows;
    const virtualRows = useMemo(() => {
        const result = [];
        let lastClient = null;
        const rows = paginatedRows;

        rows.forEach((row, index) => {
            const currentClient = row.getValue("clientGroup");
            if (groupByClient && currentClient !== lastClient) {
                // Use full filtered dataset count (not just current page),
                // so Per Client badges remain accurate across pagination.
                const stats = clientStatsMap.get(currentClient) || { total: 0 };
                const firstRowIdForClient = row.id;
                result.push({
                    type: 'header',
                    client: currentClient,
                    stats: stats,
                    id: `header-${currentClient}-${firstRowIdForClient}`
                });
                lastClient = currentClient;
            }

            // Check if this is the last task in its group for the tree branch logic
            const nextClient = index < rows.length - 1 ? rows[index + 1].getValue("clientGroup") : null;
            const isLastInGroup = groupByClient && currentClient !== nextClient;

            result.push({
                type: 'row',
                row,
                index,
                isLastInGroup,
                id: row.id
            });
        });
        return result;
    }, [paginatedRows, groupByClient, clientStatsMap]);

    const rowVirtualizer = useVirtualizer({
        count: virtualRows.length,
        getScrollElement: () => parentRef.current,
        estimateSize: (index) => {
            const item = virtualRows[index];
            return item?.type === 'header' ? (compactMode ? 40 : 52) : (compactMode ? 44 : 72);
        },
        // Measure actual rendered heights so the bottom spacer stabilises and
        // columns stop shivering when scrolling to the end of the list.
        measureElement:
            typeof window !== 'undefined' &&
                navigator.userAgent.indexOf('Firefox') === -1
                ? (element) => element?.getBoundingClientRect().height
                : undefined,
        overscan: 10,
    });

    return (
        <div className={cn("w-full", fillHeight && "flex h-full min-h-0 flex-col")}>
            {/* Enhanced Toolbar */}
            <div className={cn("flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-gray-50 dark:bg-gray-800/50 rounded-t-xl border-b border-gray-200 dark:border-gray-700", fillHeight ? "shrink-0 px-4 py-2.5" : "p-4")}>
                {/* Search and Filters */}
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                    <div className="relative flex-1 min-w-[200px] max-w-sm">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <Input
                            placeholder="Search tasks, QB task no..."
                            value={globalFilter ?? ""}
                            onChange={(e) => setGlobalFilter(e.target.value)}
                            className="pl-9 h-9 bg-white dark:bg-gray-800"
                        />
                    </div>

                    {/* Status Filter */}
                    <Select value={statusFilter} onValueChange={setStatusFilter}>
                        <SelectTrigger className="w-[130px] h-9 bg-white dark:bg-gray-800">
                            <SelectValue placeholder="Status" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All Status</SelectItem>
                            {filterOptions.statuses.map(s => (
                                <SelectItem key={s} value={s}>{s}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>

                    {/* Priority Filter */}
                    <Select value={priorityFilter} onValueChange={setPriorityFilter}>
                        <SelectTrigger className="w-[130px] h-9 bg-white dark:bg-gray-800">
                            <SelectValue placeholder="Priority" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All Priority</SelectItem>
                            {filterOptions.priorities.map(p => (
                                <SelectItem key={p} value={p}>{p}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>

                    {/* Team Filter */}
                    <Select value={teamFilter} onValueChange={setTeamFilter}>
                        <SelectTrigger className="w-[130px] h-9 bg-white dark:bg-gray-800">
                            {/* Show Selected Team Name or "All Teams" */}
                            {teamFilter !== "all"
                                ? filterOptions.teams.find(t => t._id === teamFilter)?.name || "Unknown Team"
                                : "All Teams"
                            }
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All Teams</SelectItem>
                            {filterOptions.teams.map(t => (
                                <SelectItem key={t._id} value={t._id}>{t.name}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>

                    {/* Coordinator Filter */}
                    <Select value={coordinatorFilter} onValueChange={setCoordinatorFilter}>
                        <SelectTrigger className="w-[130px] h-9 bg-white dark:bg-gray-800">
                            <SelectValue placeholder="Coordinator" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All Coords</SelectItem>
                            {filterOptions.coordinators.map(c => (
                                <SelectItem key={c} value={c}>{c}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>

                    {/* Employee Filter (Searchable Combobox) */}
                    <Popover open={employeeOpen} onOpenChange={setEmployeeOpen}>
                        <PopoverTrigger asChild>
                            <Button
                                variant="outline"
                                role="combobox"
                                aria-expanded={employeeOpen}
                                className="w-[150px] h-9 justify-between bg-white dark:bg-gray-800"
                            >
                                {employeeFilter === "all"
                                    ? "All Staff"
                                    : (employeeFilter.length > 12 ? employeeFilter.slice(0, 10) + "..." : employeeFilter)}
                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-[200px] p-0">
                            <Command>
                                <CommandInput placeholder="Search staff..." />
                                <CommandList>
                                    <CommandEmpty>No staff found.</CommandEmpty>
                                    <CommandGroup>
                                        <CommandItem
                                            value="all"
                                            className="text-foreground"
                                            onSelect={() => {
                                                setEmployeeFilter("all");
                                                setEmployeeOpen(false);
                                            }}
                                        >
                                            <Check
                                                className={cn(
                                                    "mr-2 h-4 w-4",
                                                    employeeFilter === "all" ? "opacity-100" : "opacity-0"
                                                )}
                                            />
                                            All Staff
                                        </CommandItem>
                                        {filterOptions.employees.map((emp) => (
                                            <CommandItem
                                                key={emp}
                                                value={emp}
                                                className="text-foreground"
                                                onSelect={() => {
                                                    // Use emp directly instead of currentValue (which is lowercase)
                                                    setEmployeeFilter(emp === employeeFilter ? "all" : emp);
                                                    setEmployeeOpen(false);
                                                }}
                                            >
                                                <Check
                                                    className={cn(
                                                        "mr-2 h-4 w-4",
                                                        employeeFilter === emp ? "opacity-100" : "opacity-0"
                                                    )}
                                                />
                                                {emp}
                                            </CommandItem>
                                        ))}
                                    </CommandGroup>
                                </CommandList>
                            </Command>
                        </PopoverContent>
                    </Popover>

                    {/* Type Filter */}
                    <Select value={typeFilter} onValueChange={setTypeFilter}>
                        <SelectTrigger className="w-[130px] h-9 bg-white dark:bg-gray-800">
                            <SelectValue placeholder="Type" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All Types</SelectItem>
                            {filterOptions.types.map(t => (
                                <SelectItem key={t} value={t}>{t}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>

                {/* Column Visibility */}
                <div className="flex items-center gap-2">
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="outline" size="sm" className="h-9 gap-2">
                                <Columns className="h-4 w-4" />
                                Columns
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-40">
                            {table
                                .getAllColumns()
                                .filter((column) => column.getCanHide())
                                .map((column) => (
                                    <DropdownMenuCheckboxItem
                                        key={column.id}
                                        className="capitalize"
                                        checked={column.getIsVisible()}
                                        onCheckedChange={(value) => column.toggleVisibility(!!value)}
                                    >
                                        {column.id}
                                    </DropdownMenuCheckboxItem>
                                ))}
                        </DropdownMenuContent>
                    </DropdownMenu>

                    <Badge variant="secondary" className="h-9 px-3">
                        {filteredData.length} tasks
                    </Badge>
                </div>
            </div>

            {/* Enhanced Table */}
            <div
                ref={parentRef}
                className={cn(
                    "rounded-b-xl border border-t-0 border-gray-200 dark:border-gray-700 overflow-auto shadow-sm relative",
                    fillHeight ? "flex-1 min-h-[220px] overscroll-contain" : "max-h-[70vh]"
                )}
            >
                <table className="w-full caption-bottom text-sm relative border-collapse">
                    <thead className="sticky top-0 z-20 bg-gray-50 dark:bg-gray-800 shadow-sm shadow-gray-200 dark:shadow-gray-900">
                        {table.getHeaderGroups().map((headerGroup) => (
                            <tr key={headerGroup.id} className="bg-gray-50 dark:bg-gray-800 hover:bg-gray-50/50 border-b border-gray-200 dark:border-gray-700">
                                {headerGroup.headers.map((header) => (
                                    <th key={header.id} className={cn(
                                        "align-middle font-semibold text-gray-700 dark:text-gray-300 text-center border-x border-gray-200 dark:border-gray-700 first:border-l-0 last:border-r-0",
                                        compactMode ? "h-8 px-2 py-1 text-xs" : "h-12 px-4 py-3"
                                    )}>
                                        {header.isPlaceholder
                                            ? null
                                            : flexRender(header.column.columnDef.header, header.getContext())}
                                    </th>
                                ))}
                            </tr>
                        ))}
                    </thead>
                    <tbody className="[&_tr:last-child]:border-0 bg-white dark:bg-gray-900">
                        {loading ? (
                            Array.from({ length: 10 }).map((_, index) => (
                                <TableRowSkeleton key={index} />
                            ))
                        ) : virtualRows.length > 0 ? (
                            <>
                                {/* Virtual Spacer Top */}
                                {rowVirtualizer.getVirtualItems().length > 0 && rowVirtualizer.getVirtualItems()[0].start > 0 && (
                                    <tr style={{ height: `${rowVirtualizer.getVirtualItems()[0].start}px` }} className="hover:bg-transparent border-none">
                                        <td colSpan={columns.length} />
                                    </tr>
                                )}

                                {rowVirtualizer.getVirtualItems().map((virtualRow) => {
                                    const item = virtualRows[virtualRow.index];

                                    if (item.type === 'header') {
                                        return (
                                            <TableRow
                                                key={item.id}
                                                className="bg-gradient-to-r from-blue-100 via-indigo-100 to-blue-100 dark:from-slate-900 dark:via-indigo-950 dark:to-slate-900 border-b-2 border-indigo-200/90 dark:border-indigo-800 sticky top-[38px] z-10 shadow-sm"
                                            >
                                                <TableCell colSpan={columns.length} className="py-2.5 px-4 bg-gradient-to-r from-blue-100 via-indigo-100 to-blue-100 dark:from-slate-900 dark:via-indigo-950 dark:to-slate-900">
                                                    <div className="flex items-center gap-3">
                                                        <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-blue-600 shadow-md shadow-indigo-500/30 text-white font-bold shrink-0">
                                                            <Filter className="w-4 h-4" />
                                                        </div>
                                                        <div className="flex flex-wrap items-center gap-2 ml-1">
                                                            <h3 className="text-base font-bold text-indigo-950 dark:text-indigo-100 tracking-tight">
                                                                {item.client || "Uncategorized"}
                                                            </h3>
                                                            {/* Total Badge */}
                                                            <Badge variant="outline" className="bg-white/90 dark:bg-indigo-900/60 border-indigo-300 dark:border-indigo-700 text-indigo-900 dark:text-indigo-200 text-[11px] h-5 px-2 font-bold shadow-xs">
                                                                <span className="mr-1">{item.stats.total}</span>
                                                                <span className="font-medium opacity-75">Total</span>
                                                            </Badge>
                                                        </div>
                                                    </div>
                                                </TableCell>
                                            </TableRow>
                                        );
                                    }

                                    const row = item.row;
                                    const task = row.original;
                                    // Shared with the Gantt timeline (taskHighlight.js) so colours always match.
                                    const rowHighlightClass = TASK_HIGHLIGHTS[getTaskHighlight(task, now)]?.row || "";

                                    return (
                                        <tr
                                            key={item.id}
                                            data-state={row.getIsSelected() && "selected"}
                                            className={cn(
                                                "cursor-pointer border-b border-gray-200 dark:border-gray-700",
                                                "transition-all duration-300",
                                                rowHighlightClass || (item.index % 2 === 0 ? "bg-white dark:bg-gray-800" : "bg-gray-50/30 dark:bg-gray-800/50"),
                                                !rowHighlightClass && "hover:bg-blue-50/50 dark:hover:bg-blue-900/20",
                                                groupByClient && !rowHighlightClass && "border-l-2 border-l-indigo-200 dark:border-l-indigo-800",
                                                flashingRowId === row.original._id && "ring-2 ring-green-400 bg-green-50/80 dark:bg-green-900/40 transform scale-[1.002] z-50 shadow-md transition-all duration-500"
                                            )}
                                            onClick={() => (onRowClick ?? onEdit)?.(row.original)}
                                            // Callback ref: pass the raw <tr> DOM node to the virtualizer
                                            // so it can measure actual rendered heights and prevent
                                            // the bottom-spacer from jumping (column shiver fix).
                                            ref={(node) => {
                                                if (node) {
                                                    node.setAttribute('data-index', virtualRow.index);
                                                    rowVirtualizer.measureElement(node);
                                                }
                                            }}
                                        >
                                            {row.getVisibleCells().map((cell, cellIndex) => (
                                                <td key={cell.id} className={cn(
                                                    "text-center align-middle border-x border-gray-200 dark:border-gray-700 first:border-l-0 last:border-r-0",
                                                    compactMode ? "px-2 py-1 text-xs" : "p-4 py-3",
                                                    cellIndex === 0 && groupByClient && "relative"
                                                )}>
                                                    {cellIndex === 0 && groupByClient && (
                                                        <span className="absolute left-0 top-1/2 -translate-y-1/2 text-indigo-300 dark:text-indigo-700 text-sm font-mono pl-1 select-none">
                                                            {item.isLastInGroup ? "└─" : "├─"}
                                                        </span>
                                                    )}
                                                    <div className={cellIndex === 0 && groupByClient ? (compactMode ? "pl-4 text-left" : "pl-6 text-left") : ""}>
                                                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                                    </div>
                                                </td>
                                            ))}
                                        </tr>
                                    );
                                })}

                                {/* Virtual Spacer Bottom */}
                                {rowVirtualizer.getTotalSize() - (rowVirtualizer.getVirtualItems().at(-1)?.end || 0) > 0 && (
                                    <tr
                                        style={{ height: `${rowVirtualizer.getTotalSize() - (rowVirtualizer.getVirtualItems().at(-1)?.end || 0)}px` }}
                                        className="hover:bg-transparent border-none"
                                    >
                                        <td colSpan={columns.length} />
                                    </tr>
                                )}
                            </>
                        ) : (
                            <tr>
                                <td colSpan={columns.length} className="h-32 p-4 text-center align-middle">
                                    <div className="flex flex-col items-center gap-2 text-muted-foreground">
                                        <Search className="w-8 h-8 opacity-50" />
                                        <p>No tasks found</p>
                                        <p className="text-xs">Try adjusting your filters</p>
                                    </div>
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            {/* Enhanced Pagination */}
            <div className={cn("flex flex-col sm:flex-row items-center justify-between gap-4 px-2", fillHeight ? "shrink-0 py-2 border-t border-gray-200/70 dark:border-gray-700/70" : "py-4")}>
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <span>Show</span>
                    <Select
                        value={String(table.getState().pagination.pageSize)}
                        onValueChange={(value) => table.setPageSize(Number(value))}
                    >
                        <SelectTrigger className="w-[70px] h-8">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {[10, 15, 25, 50, 100].map((size) => (
                                <SelectItem key={size} value={String(size)}>
                                    {size}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <span>per page</span>
                    <span className="ml-4">
                        Page {table.getState().pagination.pageIndex + 1} of {table.getPageCount()}
                    </span>
                </div>

                {/* Color Legend — shared with the Gantt timeline */}
                <div className="hidden lg:flex items-center px-4 py-2 bg-gray-50/50 dark:bg-gray-800/50 rounded-xl border border-gray-200/50 dark:border-gray-700/50 shadow-sm">
                    <TaskHighlightLegend className="gap-6" />
                </div>

                <div className="flex items-center gap-1">
                    <Button
                        variant="outline"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => table.setPageIndex(0)}
                        disabled={!table.getCanPreviousPage()}
                    >
                        <ChevronsLeft className="h-4 w-4" />
                    </Button>
                    <Button
                        variant="outline"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => table.previousPage()}
                        disabled={!table.getCanPreviousPage()}
                    >
                        <ChevronLeft className="h-4 w-4" />
                    </Button>

                    {/* Page Numbers */}
                    <div className="flex items-center gap-1">
                        {Array.from({ length: Math.min(5, table.getPageCount()) }, (_, i) => {
                            const currentPage = table.getState().pagination.pageIndex;
                            const totalPages = table.getPageCount();
                            let pageNum;

                            if (totalPages <= 5) {
                                pageNum = i;
                            } else if (currentPage < 3) {
                                pageNum = i;
                            } else if (currentPage >= totalPages - 3) {
                                pageNum = totalPages - 5 + i;
                            } else {
                                pageNum = currentPage - 2 + i;
                            }

                            return (
                                <Button
                                    key={pageNum}
                                    variant={currentPage === pageNum ? "default" : "outline"}
                                    size="icon"
                                    className="h-8 w-8 text-xs"
                                    onClick={() => table.setPageIndex(pageNum)}
                                >
                                    {pageNum + 1}
                                </Button>
                            );
                        })}
                    </div>

                    <Button
                        variant="outline"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => table.nextPage()}
                        disabled={!table.getCanNextPage()}
                    >
                        <ChevronRight className="h-4 w-4" />
                    </Button>
                    <Button
                        variant="outline"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => table.setPageIndex(table.getPageCount() - 1)}
                        disabled={!table.getCanNextPage()}
                    >
                        <ChevronsRight className="h-4 w-4" />
                    </Button>
                </div>
            </div>
        </div>
    );
};

export default TaskDataTable;
