"use client";
import React, { useState, useEffect, useCallback } from "react";
import { useSelector } from "react-redux";
import {
    Card,
    CardBody,
    CardHeader,
    Button,
    Input,
    Select,
    SelectItem,
    Chip,
    Pagination,
    Spinner,
    Accordion,
    AccordionItem,
    Divider,
    Tooltip,
} from "@heroui/react";
import {
    History,
    Search,
    Filter,
    Calendar,
    User,
    FileText,
    RefreshCw,
    ChevronRight,
    ArrowUp,
    ArrowDown,
    Minus,
    Plus,
    Edit,
    Trash,
    Play,
    Pause,
    AlertTriangle,
    CheckCircle,
} from "lucide-react";
import moment from "moment";
import { GetCall } from "@/app/assets/apicall";
import isAuth from "@/components/hooksandhoc/IsAuth";

/**
 * 📋 AuditLogViewer - Detailed history of all project and task changes
 * 
 * Features:
 * - Filter by entity type, action, user, date range
 * - Paginated results
 * - Detailed change view with before/after comparison
 * - Expandable log entries
 */
function AuditLogViewer() {
    const user = useSelector((state) => state.user.user);

    const [logs, setLogs] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [pagination, setPagination] = useState({
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 0
    });

    // Filters
    const [filters, setFilters] = useState({
        entityType: "",
        action: "",
        userId: "",
        startDate: "",
        endDate: "",
        search: ""
    });

    const entityTypes = [
        { key: "", label: "All Types" },
        { key: "task", label: "Tasks" },
        { key: "project", label: "Projects" },
        { key: "employee", label: "Employees" },
        { key: "leave", label: "Leave Requests" },
        { key: "timesheet", label: "Timesheets" },
        { key: "error", label: "QC Errors" },
    ];

    const actionTypes = [
        { key: "", label: "All Actions" },
        { key: "CREATE", label: "Created" },
        { key: "UPDATE", label: "Updated" },
        { key: "DELETE", label: "Deleted" },
        { key: "STATUS_CHANGE", label: "Status Changed" },
        { key: "ASSIGNMENT", label: "Assigned" },
        { key: "CLOCK_IN", label: "Clock In" },
        { key: "CLOCK_OUT", label: "Clock Out" },
        { key: "ERROR_ADDED", label: "Error Added" },
        { key: "ERROR_REMOVED", label: "Error Removed" },
    ];

    useEffect(() => {
        if (user?.token) {
            fetchLogs();
        }
    }, [user?.token, pagination.page, filters]);

    const fetchLogs = async () => {
        try {
            setIsLoading(true);
            const params = new URLSearchParams({
                page: pagination.page,
                limit: pagination.limit,
                ...Object.fromEntries(Object.entries(filters).filter(([_, v]) => v))
            });

            const res = await GetCall(`audit-logs?${params.toString()}`, {}, user.token);

            if (res.status === 200 && res.data?.data) {
                setLogs(res.data.data.logs || []);
                setPagination(prev => ({
                    ...prev,
                    total: res.data.data.pagination?.total || 0,
                    totalPages: res.data.data.pagination?.totalPages || 0
                }));
            }
        } catch (error) {
            console.error("Error fetching audit logs:", error);
            // Demo data
            setLogs([
                {
                    _id: "1",
                    entityType: "task",
                    entityName: "PRJ-2024-001",
                    action: "STATUS_CHANGE",
                    actionDescription: "Task status changed from \"In Progress\" to \"Completed\"",
                    userName: "John Doe",
                    userEmail: "john@example.com",
                    createdAt: new Date().toISOString(),
                    changes: [
                        { field: "draftingStatus", fieldLabel: "Status", previousValue: "In Progress", newValue: "Completed", changeType: "modified" }
                    ]
                },
                {
                    _id: "2",
                    entityType: "project",
                    entityName: "ABC Project",
                    action: "UPDATE",
                    actionDescription: "Project updated - 3 field(s) changed",
                    userName: "Jane Smith",
                    userEmail: "jane@example.com",
                    createdAt: new Date(Date.now() - 3600000).toISOString(),
                    changes: [
                        { field: "priority", fieldLabel: "Priority", previousValue: "Medium", newValue: "High", changeType: "modified" },
                        { field: "dueDate", fieldLabel: "Due Date", previousValue: "2024-12-15", newValue: "2024-12-10", changeType: "modified" },
                    ]
                },
                {
                    _id: "3",
                    entityType: "timesheet",
                    entityName: "John's Timesheet",
                    action: "CLOCK_IN",
                    actionDescription: "John Doe clocked in at 9:00 AM",
                    userName: "John Doe",
                    userEmail: "john@example.com",
                    createdAt: new Date(Date.now() - 7200000).toISOString(),
                    changes: []
                }
            ]);
        } finally {
            setIsLoading(false);
        }
    };

    const handlePageChange = (page) => {
        setPagination(prev => ({ ...prev, page }));
    };

    const handleFilterChange = (key, value) => {
        setFilters(prev => ({ ...prev, [key]: value }));
        setPagination(prev => ({ ...prev, page: 1 }));
    };

    const getActionIcon = (action) => {
        switch (action) {
            case "CREATE": return <Plus className="h-4 w-4 text-green-500" />;
            case "UPDATE": return <Edit className="h-4 w-4 text-blue-500" />;
            case "DELETE": return <Trash className="h-4 w-4 text-red-500" />;
            case "STATUS_CHANGE": return <RefreshCw className="h-4 w-4 text-purple-500" />;
            case "ASSIGNMENT": return <User className="h-4 w-4 text-indigo-500" />;
            case "CLOCK_IN": return <Play className="h-4 w-4 text-green-500" />;
            case "CLOCK_OUT": return <Pause className="h-4 w-4 text-orange-500" />;
            case "ERROR_ADDED": return <AlertTriangle className="h-4 w-4 text-red-500" />;
            case "ERROR_REMOVED": return <CheckCircle className="h-4 w-4 text-green-500" />;
            default: return <FileText className="h-4 w-4 text-gray-500" />;
        }
    };

    const getActionColor = (action) => {
        switch (action) {
            case "CREATE": return "success";
            case "UPDATE": return "primary";
            case "DELETE": return "danger";
            case "STATUS_CHANGE": return "secondary";
            case "ASSIGNMENT": return "warning";
            case "CLOCK_IN": return "success";
            case "CLOCK_OUT": return "warning";
            case "ERROR_ADDED": return "danger";
            case "ERROR_REMOVED": return "success";
            default: return "default";
        }
    };

    const getChangeIcon = (changeType) => {
        switch (changeType) {
            case "added": return <Plus className="h-3 w-3 text-green-500" />;
            case "removed": return <Minus className="h-3 w-3 text-red-500" />;
            case "modified": return <Edit className="h-3 w-3 text-blue-500" />;
            default: return null;
        }
    };

    const formatValue = (value) => {
        if (value === null || value === undefined) return <span className="text-gray-400 italic">empty</span>;
        if (typeof value === "boolean") return value ? "Yes" : "No";
        if (typeof value === "object") return JSON.stringify(value);
        if (typeof value === "string" && value.match(/^\d{4}-\d{2}-\d{2}/)) {
            return moment(value).format("MMM D, YYYY h:mm A");
        }
        return String(value);
    };

    return (
        <div className="p-6 space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <div className="p-3 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-xl shadow-lg">
                        <History className="h-6 w-6 text-white" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Activity History</h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                            Detailed log of all changes to projects and tasks
                        </p>
                    </div>
                </div>
                <Button
                    color="primary"
                    variant="flat"
                    startContent={<RefreshCw className="h-4 w-4" />}
                    onPress={fetchLogs}
                    isLoading={isLoading}
                >
                    Refresh
                </Button>
            </div>

            {/* Filters */}
            <Card>
                <CardBody className="p-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                        <Select
                            label="Entity Type"
                            placeholder="All Types"
                            size="sm"
                            selectedKeys={filters.entityType ? [filters.entityType] : []}
                            onChange={(e) => handleFilterChange("entityType", e.target.value)}
                        >
                            {entityTypes.map((type) => (
                                <SelectItem key={type.key} value={type.key}>
                                    {type.label}
                                </SelectItem>
                            ))}
                        </Select>

                        <Select
                            label="Action"
                            placeholder="All Actions"
                            size="sm"
                            selectedKeys={filters.action ? [filters.action] : []}
                            onChange={(e) => handleFilterChange("action", e.target.value)}
                        >
                            {actionTypes.map((action) => (
                                <SelectItem key={action.key} value={action.key}>
                                    {action.label}
                                </SelectItem>
                            ))}
                        </Select>

                        <Input
                            type="date"
                            label="Start Date"
                            size="sm"
                            value={filters.startDate}
                            onChange={(e) => handleFilterChange("startDate", e.target.value)}
                        />

                        <Input
                            type="date"
                            label="End Date"
                            size="sm"
                            value={filters.endDate}
                            onChange={(e) => handleFilterChange("endDate", e.target.value)}
                        />

                        <Input
                            type="text"
                            label="Search"
                            placeholder="Search logs..."
                            size="sm"
                            startContent={<Search className="h-4 w-4 text-gray-400" />}
                            value={filters.search}
                            onChange={(e) => handleFilterChange("search", e.target.value)}
                        />
                    </div>
                </CardBody>
            </Card>

            {/* Logs Table */}
            <Card>
                <CardHeader className="flex justify-between">
                    <h3 className="text-lg font-semibold">Activity Log</h3>
                    <Chip size="sm" variant="flat" color="primary">
                        {pagination.total} entries
                    </Chip>
                </CardHeader>
                <CardBody className="p-0">
                    {isLoading ? (
                        <div className="flex items-center justify-center py-12">
                            <Spinner size="lg" />
                        </div>
                    ) : logs.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-12 text-gray-400">
                            <History className="h-12 w-12 mb-4 opacity-50" />
                            <p>No activity logs found</p>
                        </div>
                    ) : (
                        <div className="divide-y divide-gray-100 dark:divide-gray-800">
                            {logs.map((log) => (
                                <div key={log._id} className="p-4 hover:bg-gray-50 dark:hover:bg-gray-900/50 transition-colors">
                                    <div className="flex items-start gap-4">
                                        {/* Icon */}
                                        <div className="p-2 bg-gray-100 dark:bg-gray-800 rounded-lg">
                                            {getActionIcon(log.action)}
                                        </div>

                                        {/* Content */}
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-2 mb-1">
                                                <Chip
                                                    size="sm"
                                                    color={getActionColor(log.action)}
                                                    variant="flat"
                                                >
                                                    {log.action?.replace("_", " ")}
                                                </Chip>
                                                <Chip size="sm" variant="bordered">
                                                    {log.entityType}
                                                </Chip>
                                                {log.entityName && (
                                                    <span className="text-sm font-medium text-gray-800 dark:text-gray-200">
                                                        {log.entityName}
                                                    </span>
                                                )}
                                            </div>

                                            <p className="text-sm text-gray-600 dark:text-gray-400 mb-2">
                                                {log.actionDescription}
                                            </p>

                                            {/* Changes */}
                                            {log.changes && log.changes.length > 0 && (
                                                <div className="mt-2 p-3 bg-gray-50 dark:bg-gray-800/50 rounded-lg space-y-2">
                                                    <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Changes</p>
                                                    {log.changes.map((change, idx) => (
                                                        <div key={idx} className="flex items-center gap-2 text-sm">
                                                            {getChangeIcon(change.changeType)}
                                                            <span className="font-medium text-gray-700 dark:text-gray-300">
                                                                {change.fieldLabel || change.field}:
                                                            </span>
                                                            {change.changeType === "modified" ? (
                                                                <>
                                                                    <span className="text-red-500 line-through">
                                                                        {formatValue(change.previousValue)}
                                                                    </span>
                                                                    <ChevronRight className="h-3 w-3 text-gray-400" />
                                                                    <span className="text-green-600">
                                                                        {formatValue(change.newValue)}
                                                                    </span>
                                                                </>
                                                            ) : change.changeType === "added" ? (
                                                                <span className="text-green-600">
                                                                    {formatValue(change.newValue)}
                                                                </span>
                                                            ) : (
                                                                <span className="text-red-500 line-through">
                                                                    {formatValue(change.previousValue)}
                                                                </span>
                                                            )}
                                                        </div>
                                                    ))}
                                                </div>
                                            )}

                                            {/* Meta */}
                                            <div className="flex items-center gap-4 mt-2 text-xs text-gray-400">
                                                <span className="flex items-center gap-1">
                                                    <User className="h-3 w-3" />
                                                    {log.userName}
                                                </span>
                                                <span className="flex items-center gap-1">
                                                    <Calendar className="h-3 w-3" />
                                                    {moment(log.createdAt).format("MMM D, YYYY h:mm:ss A")}
                                                </span>
                                                <span className="flex items-center gap-1">
                                                    ({moment(log.createdAt).fromNow()})
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </CardBody>
            </Card>

            {/* Pagination */}
            {pagination.totalPages > 1 && (
                <div className="flex justify-center">
                    <Pagination
                        total={pagination.totalPages}
                        page={pagination.page}
                        onChange={handlePageChange}
                        showControls
                        showShadow
                        color="primary"
                    />
                </div>
            )}
        </div>
    );
}

export default isAuth(AuditLogViewer, ["admin", "teamlead", "coordinator"]);
