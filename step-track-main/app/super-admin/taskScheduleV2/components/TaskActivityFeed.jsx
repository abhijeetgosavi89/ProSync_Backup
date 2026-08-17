"use client";
import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
    Card,
    CardBody,
    Chip,
    Avatar,
    Button,
    Spinner,
    Dropdown,
    DropdownTrigger,
    DropdownMenu,
    DropdownItem,
    Input,
    Tooltip,
    Modal,
    ModalContent,
    ModalHeader,
    ModalBody,
    ModalFooter,
    Divider
} from "@heroui/react";
import {
    Activity,
    Clock,
    Filter,
    Search,
    RefreshCw,
    PlusCircle,
    Edit3,
    CheckCircle2,
    UserPlus,
    AlertTriangle,
    ArrowRight,
    Trash2,
    FileText,
    Calendar,
    Building2,
    ChevronDown,
    MoreVertical,
    Eye,
    ArrowUpDown,
    Users,
    Timer,
    TrendingUp,
    ClipboardCheck,
    GitCommitHorizontal
} from "lucide-react";
import moment from "moment";
import { GetCall } from "@/app/assets/apicall";
import { useSelector } from "react-redux";

// Activity type configurations with detailed icons and colors
const ACTIVITY_TYPES = {
    "CREATE": {
        label: "Created",
        icon: PlusCircle,
        color: "bg-emerald-500",
        chipColor: "success",
        description: "New task was created"
    },
    "UPDATE": {
        label: "Updated",
        icon: Edit3,
        color: "bg-blue-500",
        chipColor: "primary",
        description: "Task details were modified"
    },
    "STATUS_CHANGE": {
        label: "Status Changed",
        icon: ArrowRight,
        color: "bg-purple-500",
        chipColor: "secondary",
        description: "Task status was changed"
    },
    "ASSIGNMENT": {
        label: "Assigned",
        icon: UserPlus,
        color: "bg-cyan-500",
        chipColor: "primary",
        description: "Employee was assigned/unassigned"
    },
    "DELETE": {
        label: "Deleted",
        icon: Trash2,
        color: "bg-red-600",
        chipColor: "danger",
        description: "Task was deleted"
    },
    "ERROR_ADDED": {
        label: "Error Reported",
        icon: AlertTriangle,
        color: "bg-red-500",
        chipColor: "danger",
        description: "QC error was added"
    },
    "ERROR_REMOVED": {
        label: "Error Resolved",
        icon: CheckCircle2,
        color: "bg-emerald-600",
        chipColor: "success",
        description: "QC error was resolved"
    },
    "QC_REVIEW_STARTED": {
        label: "QC Started",
        icon: ClipboardCheck,
        color: "bg-indigo-500",
        chipColor: "secondary",
        description: "QC review started"
    },
    "QC_CLEARED": {
        label: "QC Cleared",
        icon: CheckCircle2,
        color: "bg-green-600",
        chipColor: "success",
        description: "Task passed QC review"
    },
    "TASK_REOPENED": {
        label: "Reopened",
        icon: RefreshCw,
        color: "bg-amber-500",
        chipColor: "warning",
        description: "Task was reopened"
    }
};

const DEFAULT_CONFIG = {
    label: "Activity",
    icon: Activity,
    color: "bg-slate-500",
    chipColor: "default",
    description: "Task activity"
};

// Date range options
const DATE_RANGE_OPTIONS = [
    { key: "today", label: "Today" },
    { key: "yesterday", label: "Yesterday" },
    { key: "week", label: "This Week" },
    { key: "month", label: "This Month" },
    { key: "all", label: "All Time" }
];

// Sort options
const SORT_OPTIONS = [
    { key: "newest", label: "Newest First", icon: ArrowUpDown },
    { key: "oldest", label: "Oldest First", icon: ArrowUpDown }
];

export default function TaskActivityFeed({ tasks = [] }) {
    const user = useSelector((state) => state.user.user);
    const [activities, setActivities] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState("");
    const [actionFilter, setActionFilter] = useState("all");
    const [dateRange, setDateRange] = useState("today");
    const [sortOrder, setSortOrder] = useState("newest");
    const [page, setPage] = useState(1);
    const [hasMore, setHasMore] = useState(true);
    const [selectedActivity, setSelectedActivity] = useState(null);
    const [detailModalOpen, setDetailModalOpen] = useState(false);
    const [stats, setStats] = useState({ total: 0, today: 0, thisWeek: 0 });

    // Fetch activities from audit log
    const fetchActivities = useCallback(async (reset = false) => {
        if (!user?.token) return;

        setLoading(true);
        try {
            const currentPage = reset ? 1 : page;

            // Build query params
            let queryParams = `page=${currentPage}&limit=50&entityType=task`;

            // Add date range filter
            if (dateRange !== "all") {
                const now = new Date();
                let startDate;
                switch (dateRange) {
                    case "today":
                        startDate = new Date(now.setHours(0, 0, 0, 0));
                        break;
                    case "yesterday":
                        startDate = new Date(now.setDate(now.getDate() - 1));
                        startDate.setHours(0, 0, 0, 0);
                        break;
                    case "week":
                        startDate = new Date(now.setDate(now.getDate() - 7));
                        break;
                    case "month":
                        startDate = new Date(now.setMonth(now.getMonth() - 1));
                        break;
                }
                if (startDate) {
                    queryParams += `&startDate=${startDate.toISOString()}`;
                }
            }

            // Add action filter
            if (actionFilter !== "all") {
                queryParams += `&action=${actionFilter}`;
            }

            const res = await GetCall(`audit-logs?${queryParams}`, "", user.token);

            if (res.status === 200 && res.data) {
                const responseData = res.data.data || res.data;
                const logs = responseData.logs || responseData || [];

                if (!Array.isArray(logs)) {
                    console.warn("Unexpected logs format:", logs);
                    setLoading(false);
                    return;
                }

                // Transform audit logs to activity format with rich details
                const transformedActivities = logs.map(log => ({
                    _id: log._id,
                    action: log.action,
                    entityType: log.entityType,
                    entityId: log.entityId,
                    entityName: log.entityName || "Unknown Task",
                    projectNumber: log.metadata?.projectName || log.entityName,
                    projectName: log.metadata?.projectName,
                    clientName: log.metadata?.clientName,
                    userId: log.userId,
                    userName: log.userName || "System",
                    userEmail: log.userEmail,
                    userInitials: getInitials(log.userName),
                    changes: log.changes || [],
                    previousState: log.previousState,
                    newState: log.newState,
                    actionDescription: log.actionDescription,
                    timestamp: log.createdAt,
                    metadata: log.metadata,
                    description: generateSmartDescription(log)
                }));

                if (reset) {
                    setActivities(transformedActivities);
                    setPage(1);

                    // Calculate stats
                    const today = new Date().setHours(0, 0, 0, 0);
                    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
                    setStats({
                        total: responseData.pagination?.total || logs.length,
                        today: logs.filter(l => new Date(l.createdAt) >= today).length,
                        thisWeek: logs.filter(l => new Date(l.createdAt) >= weekAgo).length
                    });
                } else {
                    setActivities(prev => [...prev, ...transformedActivities]);
                }

                const pagination = responseData.pagination;
                setHasMore(pagination ? pagination.page < pagination.totalPages : logs.length === 50);
            }
        } catch (error) {
            console.error("Failed to fetch activities:", error);
        } finally {
            setLoading(false);
        }
    }, [user?.token, page, dateRange, actionFilter]);

    // Get user initials
    const getInitials = (name) => {
        if (!name || name === "System") return "SY";
        const parts = name.trim().split(" ");
        return parts.length > 1
            ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
            : name.substring(0, 2).toUpperCase();
    };

    // Generate smart description based on changes
    const generateSmartDescription = (log) => {
        const changes = log.changes || [];
        const action = log.action;
        const desc = log.actionDescription || "";

        if (action === "CREATE") {
            return `created task "${log.entityName}"`;
        }
        if (action === "DELETE") {
            return `deleted task "${log.entityName}"`;
        }
        if (action === "STATUS_CHANGE" || changes.some(c => c.field === "draftingStatus")) {
            const statusChange = changes.find(c => c.field === "draftingStatus");
            if (statusChange) {
                return `changed status from "${statusChange.previousValue}" to "${statusChange.newValue}"`;
            }
        }
        if (action === "ASSIGNMENT" || changes.some(c => c.field === "employee")) {
            return `updated team assignments`;
        }
        if (changes.some(c => c.field === "employeeErrors")) {
            return `added/modified QC errors`;
        }
        if (changes.some(c => c.field === "draftingHours" || c.field === "qcHours")) {
            const draftHours = changes.find(c => c.field === "draftingHours");
            const qcHours = changes.find(c => c.field === "qcHours");
            let parts = [];
            if (draftHours) parts.push(`drafting: ${draftHours.newValue}h`);
            if (qcHours) parts.push(`QC: ${qcHours.newValue}h`);
            return `updated hours (${parts.join(", ")})`;
        }

        // Fallback to field-based description
        if (changes.length > 0) {
            const fieldNames = changes.slice(0, 3).map(c => c.fieldLabel || c.field).join(", ");
            return `updated ${fieldNames}${changes.length > 3 ? ` +${changes.length - 3} more` : ""}`;
        }

        return desc || action.toLowerCase().replace(/_/g, " ");
    };

    // Format change value for display
    const formatChangeValue = (value) => {
        if (value === null || value === undefined) return "—";
        if (typeof value === "boolean") return value ? "Yes" : "No";
        if (typeof value === "object") {
            if (Array.isArray(value)) return `${value.length} items`;
            return JSON.stringify(value).substring(0, 50);
        }
        return String(value);
    };

    useEffect(() => {
        fetchActivities(true);
    }, [user?.token, dateRange, actionFilter]);

    // Filter activities by search
    const filteredActivities = useMemo(() => {
        let filtered = [...activities];

        if (searchQuery) {
            const query = searchQuery.toLowerCase();
            filtered = filtered.filter(a =>
                a.entityName?.toLowerCase().includes(query) ||
                a.projectNumber?.toLowerCase().includes(query) ||
                a.userName?.toLowerCase().includes(query) ||
                a.clientName?.toLowerCase().includes(query) ||
                a.description?.toLowerCase().includes(query)
            );
        }

        // Sort
        filtered.sort((a, b) => {
            const dateA = new Date(a.timestamp);
            const dateB = new Date(b.timestamp);
            return sortOrder === "newest" ? dateB - dateA : dateA - dateB;
        });

        return filtered;
    }, [activities, searchQuery, sortOrder]);

    // Group activities by date
    const groupedActivities = useMemo(() => {
        const groups = {};

        filteredActivities.forEach(activity => {
            const date = moment(activity.timestamp).format("YYYY-MM-DD");
            const label = moment(activity.timestamp).calendar(null, {
                sameDay: '[Today]',
                lastDay: '[Yesterday]',
                lastWeek: 'dddd',
                sameElse: 'MMM DD, YYYY'
            });

            if (!groups[date]) {
                groups[date] = { label, activities: [] };
            }
            groups[date].activities.push(activity);
        });

        return Object.entries(groups).sort((a, b) =>
            sortOrder === "newest" ? b[0].localeCompare(a[0]) : a[0].localeCompare(b[0])
        );
    }, [filteredActivities, sortOrder]);

    const handleLoadMore = () => {
        setPage(prev => prev + 1);
        fetchActivities(false);
    };

    const openDetailModal = (activity) => {
        setSelectedActivity(activity);
        setDetailModalOpen(true);
    };

    return (
        <div className="flex flex-col h-full p-4 gap-4">
            {/* Header & Stats */}
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-center gap-4">
                    <div className="p-3 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 text-white">
                        <Activity className="w-6 h-6" />
                    </div>
                    <div>
                        <h3 className="font-bold text-xl text-foreground">Activity Feed</h3>
                        <p className="text-sm text-muted-foreground">
                            Real-time task change history • {stats.total} total activities
                        </p>
                    </div>
                </div>

                {/* Quick Stats */}
                <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white dark:bg-slate-800/50 border border-border">
                        <TrendingUp className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
                        <span className="text-sm text-foreground">{stats.today} today</span>
                    </div>
                    <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white dark:bg-slate-800/50 border border-border">
                        <Calendar className="w-4 h-4 text-blue-500 dark:text-blue-400" />
                        <span className="text-sm text-foreground">{stats.thisWeek} this week</span>
                    </div>
                </div>
            </div>

            {/* Filters Row */}
            <div className="flex flex-wrap items-center gap-3 p-3 rounded-xl bg-white dark:bg-slate-800/30 border border-border">
                {/* Search */}
                <div className="relative flex-1 min-w-[200px]">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                        placeholder="Search by project, user, or change..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        classNames={{
                            input: "pl-9 bg-background dark:bg-slate-700/50 border-border",
                            inputWrapper: "bg-background dark:bg-slate-700/50 border-border"
                        }}
                        size="sm"
                        isClearable
                        onClear={() => setSearchQuery("")}
                    />
                </div>

                {/* Action Type Filter */}
                <Dropdown>
                    <DropdownTrigger>
                        <Button
                            variant="flat"
                            size="sm"
                            className="bg-background dark:bg-slate-700/50 border-border text-foreground"
                            startContent={<Filter className="w-4 h-4" />}
                            endContent={<ChevronDown className="w-3 h-3" />}
                        >
                            {actionFilter === "all" ? "All Actions" : ACTIVITY_TYPES[actionFilter]?.label || actionFilter}
                        </Button>
                    </DropdownTrigger>
                    <DropdownMenu
                        aria-label="Action type filter"
                        selectionMode="single"
                        selectedKeys={new Set([actionFilter])}
                        onSelectionChange={(keys) => setActionFilter(Array.from(keys)[0])}
                        className="bg-background dark:bg-slate-800 border-border"
                    >
                        <DropdownItem key="all">All Actions</DropdownItem>
                        <DropdownItem key="CREATE">Task Created</DropdownItem>
                        <DropdownItem key="UPDATE">Task Updated</DropdownItem>
                        <DropdownItem key="STATUS_CHANGE">Status Changed</DropdownItem>
                        <DropdownItem key="ASSIGNMENT">Team Assignment</DropdownItem>
                        <DropdownItem key="DELETE">Task Deleted</DropdownItem>
                        <DropdownItem key="ERROR_ADDED">Error Added</DropdownItem>
                        <DropdownItem key="QC_CLEARED">QC Cleared</DropdownItem>
                    </DropdownMenu>
                </Dropdown>

                {/* Date Range Filter */}
                <Dropdown>
                    <DropdownTrigger>
                        <Button
                            variant="flat"
                            size="sm"
                            className="bg-background dark:bg-slate-700/50 border-border text-foreground"
                            startContent={<Calendar className="w-4 h-4" />}
                            endContent={<ChevronDown className="w-3 h-3" />}
                        >
                            {DATE_RANGE_OPTIONS.find(o => o.key === dateRange)?.label || "All Time"}
                        </Button>
                    </DropdownTrigger>
                    <DropdownMenu
                        aria-label="Date range filter"
                        selectionMode="single"
                        selectedKeys={new Set([dateRange])}
                        onSelectionChange={(keys) => setDateRange(Array.from(keys)[0])}
                        className="bg-background dark:bg-slate-800 border-border"
                    >
                        {DATE_RANGE_OPTIONS.map(option => (
                            <DropdownItem key={option.key}>{option.label}</DropdownItem>
                        ))}
                    </DropdownMenu>
                </Dropdown>

                {/* Sort */}
                <Dropdown>
                    <DropdownTrigger>
                        <Button
                            variant="flat"
                            size="sm"
                            className="bg-background dark:bg-slate-700/50 border-border text-foreground"
                            startContent={<ArrowUpDown className="w-4 h-4" />}
                        >
                            {sortOrder === "newest" ? "Newest" : "Oldest"}
                        </Button>
                    </DropdownTrigger>
                    <DropdownMenu
                        aria-label="Sort order"
                        selectionMode="single"
                        selectedKeys={new Set([sortOrder])}
                        onSelectionChange={(keys) => setSortOrder(Array.from(keys)[0])}
                        className="bg-background dark:bg-slate-800 border-border"
                    >
                        <DropdownItem key="newest">Newest First</DropdownItem>
                        <DropdownItem key="oldest">Oldest First</DropdownItem>
                    </DropdownMenu>
                </Dropdown>

                {/* Refresh */}
                <Button
                    isIconOnly
                    variant="flat"
                    size="sm"
                    className="bg-background dark:bg-slate-700/50 border-border text-foreground"
                    onPress={() => fetchActivities(true)}
                    isLoading={loading}
                >
                    <RefreshCw className="w-4 h-4" />
                </Button>
            </div>

            {/* Activity Timeline */}
            <div className="flex-1 overflow-y-auto">
                {loading && activities.length === 0 ? (
                    <div className="flex items-center justify-center h-64">
                        <Spinner size="lg" color="primary" />
                    </div>
                ) : filteredActivities.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-64 text-muted-foreground">
                        <Activity className="w-16 h-16 mb-4 opacity-30" />
                        <p className="text-lg font-medium">No activities found</p>
                        <p className="text-sm mt-1">Try adjusting your filters or create a new task</p>
                        <Button
                            variant="flat"
                            size="sm"
                            className="mt-4"
                            onPress={() => {
                                setActionFilter("all");
                                setDateRange("all");
                                setSearchQuery("");
                            }}
                        >
                            Clear Filters
                        </Button>
                    </div>
                ) : (
                    <div className="space-y-6">
                        {groupedActivities.map(([date, group]) => (
                            <div key={date}>
                                {/* Date Header */}
                                <div className="flex items-center gap-3 mb-3 sticky top-0 bg-background/95 dark:bg-slate-900/95 py-2 z-10">
                                    <div className="flex items-center gap-2 px-4 py-1.5 rounded-full bg-white dark:bg-slate-800 border border-border">
                                        <Calendar className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                                        <span className="text-xs font-semibold text-foreground">
                                            {group.label}
                                        </span>
                                        <span className="text-xs text-muted-foreground">
                                            ({group.activities.length})
                                        </span>
                                    </div>
                                    <div className="flex-1 h-px bg-gradient-to-r from-border to-transparent" />
                                </div>

                                {/* Activities for this date */}
                                <div className="space-y-2 pl-2">
                                    {group.activities.map((activity, idx) => {
                                        const config = ACTIVITY_TYPES[activity.action] || DEFAULT_CONFIG;
                                        const Icon = config.icon;
                                        const hasChanges = activity.changes?.length > 0;

                                        return (
                                            <Card
                                                key={activity._id || idx}
                                                className="bg-card dark:bg-slate-800/40 border border-border hover:bg-muted dark:hover:bg-slate-800/60 hover:border-border transition-all cursor-pointer"
                                                as="div"
                                                onClick={(e) => {
                                                    // Don't trigger if clicking the eye button
                                                    if (!e.target.closest('button')) {
                                                        openDetailModal(activity);
                                                    }
                                                }}
                                            >
                                                <CardBody className="p-3">
                                                    <div className="flex items-start gap-3">
                                                        {/* Timeline Indicator */}
                                                        <div className="relative flex flex-col items-center">
                                                            <div className={`p-2 rounded-lg ${config.color} text-white shrink-0`}>
                                                                <Icon className="w-4 h-4" />
                                                            </div>
                                                            <div className="w-0.5 h-full bg-slate-700/50 absolute top-10" />
                                                        </div>

                                                        {/* Content */}
                                                        <div className="flex-1 min-w-0">
                                                            <div className="flex items-center gap-2 flex-wrap">
                                                                <span className="font-semibold text-sm text-foreground">
                                                                    {activity.entityName}
                                                                </span>
                                                                <Chip
                                                                    size="sm"
                                                                    variant="flat"
                                                                    color={config.chipColor}
                                                                    className="h-5"
                                                                >
                                                                    {config.label}
                                                                </Chip>
                                                                {hasChanges && (
                                                                    <Chip
                                                                        size="sm"
                                                                        variant="bordered"
                                                                        className="h-5 border-slate-600"
                                                                    >
                                                                        {activity.changes.length} changes
                                                                    </Chip>
                                                                )}
                                                            </div>

                                                            <p className="text-sm text-muted-foreground mt-0.5">
                                                                <span className="font-medium text-foreground">{activity.userName}</span>
                                                                {" "}{activity.description}
                                                            </p>

                                                            {/* Preview of changes */}
                                                            {hasChanges && activity.changes.slice(0, 2).map((change, i) => (
                                                                <div key={i} className="flex items-center gap-2 mt-1 text-xs">
                                                                    <GitCommitHorizontal className="w-3 h-3 text-muted-foreground" />
                                                                    <span className="text-muted-foreground">{change.fieldLabel || change.field}:</span>
                                                                    <span className="text-red-400 line-through">
                                                                        {formatChangeValue(change.previousValue)}
                                                                    </span>
                                                                    <ArrowRight className="w-3 h-3 text-muted-foreground" />
                                                                    <span className="text-emerald-400">
                                                                        {formatChangeValue(change.newValue)}
                                                                    </span>
                                                                </div>
                                                            ))}

                                                            {activity.clientName && (
                                                                <div className="flex items-center gap-1.5 mt-1.5 text-xs text-muted-foreground">
                                                                    <Building2 className="w-3 h-3" />
                                                                    <span>{activity.clientName}</span>
                                                                </div>
                                                            )}
                                                        </div>

                                                        {/* Right side - Timestamp & User */}
                                                        <div className="flex flex-col items-end gap-2 shrink-0">
                                                            <span className="text-xs text-muted-foreground">
                                                                {moment(activity.timestamp).format("h:mm A")}
                                                            </span>
                                                            <Tooltip content={`${activity.userName}\n${activity.userEmail}`}>
                                                                <Avatar
                                                                    size="sm"
                                                                    name={activity.userInitials}
                                                                    className="w-7 h-7 text-[10px] bg-muted dark:bg-slate-700"
                                                                />
                                                            </Tooltip>
                                                            <Button
                                                                isIconOnly
                                                                size="sm"
                                                                variant="light"
                                                                className="w-6 h-6 min-w-6"
                                                                onPress={() => openDetailModal(activity)}
                                                            >
                                                                <Eye className="w-3 h-3" />
                                                            </Button>
                                                        </div>
                                                    </div>
                                                </CardBody>
                                            </Card>
                                        );
                                    })}
                                </div>
                            </div>
                        ))}

                        {/* Load More */}
                        {hasMore && (
                            <div className="flex justify-center py-4">
                                <Button
                                    variant="flat"
                                    size="md"
                                    onPress={handleLoadMore}
                                    isLoading={loading}
                                    className="bg-muted dark:bg-slate-800 border border-border"
                                >
                                    Load More Activities
                                </Button>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Activity Detail Modal */}
            <Modal
                isOpen={detailModalOpen}
                onOpenChange={setDetailModalOpen}
                size="2xl"
                classNames={{
                    base: "bg-background dark:bg-slate-900 border border-border",
                    header: "border-b border-border",
                    body: "py-4"
                }}
            >
                <ModalContent>
                    {selectedActivity && (
                        <>
                            <ModalHeader className="flex items-center gap-3">
                                <div className={`p-2 rounded-lg ${(ACTIVITY_TYPES[selectedActivity.action] || DEFAULT_CONFIG).color} text-white`}>
                                    {React.createElement((ACTIVITY_TYPES[selectedActivity.action] || DEFAULT_CONFIG).icon, { className: "w-5 h-5" })}
                                </div>
                                <div>
                                    <h3 className="text-lg font-semibold text-foreground">
                                        {selectedActivity.entityName}
                                    </h3>
                                    <p className="text-sm text-muted-foreground">
                                        {(ACTIVITY_TYPES[selectedActivity.action] || DEFAULT_CONFIG).description}
                                    </p>
                                </div>
                            </ModalHeader>
                            <ModalBody>
                                {/* Metadata Grid */}
                                <div className="grid grid-cols-2 gap-4 mb-4">
                                    <div className="p-3 rounded-lg bg-muted dark:bg-slate-800/50">
                                        <span className="text-xs text-muted-foreground">Performed By</span>
                                        <div className="flex items-center gap-2 mt-1">
                                            <Avatar size="sm" name={selectedActivity.userInitials} className="w-6 h-6" />
                                            <div>
                                                <p className="text-sm font-medium text-foreground">{selectedActivity.userName}</p>
                                                <p className="text-xs text-muted-foreground">{selectedActivity.userEmail}</p>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="p-3 rounded-lg bg-muted dark:bg-slate-800/50">
                                        <span className="text-xs text-muted-foreground">Timestamp</span>
                                        <p className="text-sm font-medium text-foreground mt-1">
                                            {moment(selectedActivity.timestamp).format("MMM DD, YYYY")}
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                            {moment(selectedActivity.timestamp).format("h:mm:ss A")}
                                        </p>
                                    </div>
                                </div>

                                {/* Changes Table */}
                                {selectedActivity.changes?.length > 0 && (
                                    <div className="rounded-lg border border-border overflow-hidden">
                                        <div className="bg-muted dark:bg-slate-800 px-4 py-2 border-b border-border">
                                            <h4 className="text-sm font-semibold text-foreground flex items-center gap-2">
                                                <GitCommitHorizontal className="w-4 h-4 text-indigo-400" />
                                                Changes ({selectedActivity.changes.length})
                                            </h4>
                                        </div>
                                        <div className="divide-y divide-border">
                                            {selectedActivity.changes.map((change, i) => (
                                                <div key={i} className="px-4 py-3 flex items-center gap-4 hover:bg-muted dark:hover:bg-slate-800/50">
                                                    <div className="w-1/4">
                                                        <span className="text-sm font-medium text-foreground">
                                                            {change.fieldLabel || change.field}
                                                        </span>
                                                    </div>
                                                    <div className="w-1/3">
                                                        <span className="text-xs text-muted-foreground block">Before</span>
                                                        <span className="text-sm text-red-400">
                                                            {formatChangeValue(change.previousValue)}
                                                        </span>
                                                    </div>
                                                    <ArrowRight className="w-4 h-4 text-muted-foreground shrink-0" />
                                                    <div className="w-1/3">
                                                        <span className="text-xs text-muted-foreground block">After</span>
                                                        <span className="text-sm text-emerald-400">
                                                            {formatChangeValue(change.newValue)}
                                                        </span>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {/* Action Description */}
                                {selectedActivity.actionDescription && (
                                    <div className="mt-4 p-3 rounded-lg bg-slate-800/50">
                                        <span className="text-xs text-slate-500">Description</span>
                                        <p className="text-sm text-slate-300 mt-1">{selectedActivity.actionDescription}</p>
                                    </div>
                                )}
                            </ModalBody>
                            <ModalFooter>
                                <Button
                                    variant="light"
                                    onPress={() => setDetailModalOpen(false)}
                                >
                                    Close
                                </Button>
                            </ModalFooter>
                        </>
                    )}
                </ModalContent>
            </Modal>
        </div>
    );
}
