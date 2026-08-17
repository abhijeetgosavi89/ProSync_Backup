"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useSelector } from "react-redux";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip";
import { Separator } from "@/components/ui/separator";
import { Input } from "@/components/ui/input";

import {
    History,
    Search,
    ChevronDown,
    ChevronUp,
    Clock,
    User,
    Edit,
    Trash,
    Plus,
    AlertTriangle,
    CheckCircle,
    FileEdit,
    Eye,
    Shield,
    RefreshCw,
    Calendar,
    MessageCircle,
    Loader2,
} from "lucide-react";
import { GetCall } from "@/app/assets/apicall";
import axios from "axios";

/**
 * 📜 TaskHistoryModal - Complete Audit Log Viewer
 * Migrated to shadcn/ui
 */

const ACTION_CONFIG = {
    CREATE: { icon: Plus, color: "bg-green-500", label: "Created" },
    UPDATE: { icon: Edit, color: "bg-blue-500", label: "Updated" },
    DELETE: { icon: Trash, color: "bg-red-500", label: "Deleted" },
    STATUS_CHANGE: { icon: Eye, color: "bg-purple-500", label: "Status Changed" },
    ASSIGNMENT: { icon: User, color: "bg-teal-500", label: "Assignment" },
    CLOCK_IN: { icon: Clock, color: "bg-amber-500", label: "Clock In" },
    CLOCK_OUT: { icon: Clock, color: "bg-orange-500", label: "Clock Out" },
    RESTORE: { icon: RefreshCw, color: "bg-cyan-500", label: "Restored" },
    ARCHIVE: { icon: Trash, color: "bg-gray-500", label: "Archived" },
    COMMENT: { icon: MessageCircle, color: "bg-indigo-500", label: "Comment" },
    ERROR_ADDED: { icon: AlertTriangle, color: "bg-red-400", label: "Error Added" },
    ERROR_REMOVED: { icon: CheckCircle, color: "bg-green-400", label: "Error Removed" },
    QC_REVIEW_STARTED: { icon: Eye, color: "bg-blue-400", label: "QC Review Started" },
    ERROR_RECTIFIED: { icon: FileEdit, color: "bg-purple-400", label: "Error Rectified" },
    RECTIFICATION_VERIFIED: { icon: CheckCircle, color: "bg-green-400", label: "Rectification Verified" },
    QC_CLEARED: { icon: Shield, color: "bg-emerald-500", label: "QC Cleared" },
    TASK_REOPENED: { icon: RefreshCw, color: "bg-amber-400", label: "Task Reopened" },
};

export default function TaskHistoryModal({
    isOpen,
    onClose,
    taskId,
    entityType = "task",
    entityName = "",
}) {
    // ✅ Get user token for authenticated API calls
    const user = useSelector((state) => state.user?.user);

    const [loading, setLoading] = useState(true);
    const [auditLogs, setAuditLogs] = useState([]);
    const [flowHistory, setFlowHistory] = useState([]);
    const [activeTab, setActiveTab] = useState("all");
    const [searchQuery, setSearchQuery] = useState("");
    const [expandedItems, setExpandedItems] = useState({});

    useEffect(() => {
        if (isOpen && taskId) {
            fetchHistory();
        }
    }, [isOpen, taskId]);

    const fetchHistory = async () => {
        setLoading(true);
        try {
            // Fetch audit logs from proxied backend endpoint (with auth token)
            const auditResponse = await axios.get(
                `/api/audit-logs?entityType=${entityType}&entityId=${taskId}&limit=100`,
                {
                    headers: {
                        'Authorization': user?.token ? `Bearer ${user.token}` : ''
                    }
                }
            );
            console.log('📋 Audit logs response:', auditResponse);

            // Handle response from backend (success + data.logs structure)
            const responseData = auditResponse?.data || auditResponse;
            if (responseData?.success) {
                // Response structure: { success: true, data: { logs: [...] }, logs: [...] }
                const logs = responseData.data?.logs || responseData.logs || [];
                console.log('📋 Parsed audit logs:', logs);
                setAuditLogs(Array.isArray(logs) ? logs : []);
            } else {
                console.log('📋 No success in response or no logs');
                setAuditLogs([]);
            }

            // Fetch flow history (QC workflow events) - wrapped to not fail if endpoint missing
            try {
                const flowResponse = await GetCall(`task/${taskId}/flow-history`, null, user?.token);
                if (flowResponse?.success) {
                    setFlowHistory(flowResponse.history || []);
                }
            } catch (flowErr) {
                console.log('Flow history endpoint not available');
            }
        } catch (error) {
            console.error("Error fetching history:", error);
            setAuditLogs([]);
        } finally {
            setLoading(false);
        }
    };

    // Combine and sort all history events
    const combinedHistory = useMemo(() => {
        const auditItems = auditLogs.map(log => ({
            ...log,
            source: 'audit',
            timestamp: log.createdAt || log.timestamp,
        }));

        const flowItems = flowHistory.map(item => ({
            ...item,
            source: 'flow',
            userName: item.performedBy,
            actionDescription: item.notes,
        }));

        const combined = [...auditItems, ...flowItems]
            .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

        // Filter by search
        if (searchQuery.trim()) {
            const query = searchQuery.toLowerCase();
            return combined.filter(item =>
                item.userName?.toLowerCase().includes(query) ||
                item.action?.toLowerCase().includes(query) ||
                item.actionDescription?.toLowerCase().includes(query)
            );
        }

        // Filter by tab
        if (activeTab === 'qc') {
            return combined.filter(item =>
                item.action?.includes('QC') ||
                item.action?.includes('ERROR') ||
                item.action?.includes('RECTIFICATION') ||
                item.source === 'flow' ||
                // Include generic updates that touched error fields
                item.changes?.some(c =>
                    c.field?.toLowerCase().includes('error') ||
                    c.fieldLabel?.toLowerCase().includes('error')
                )
            );
        }
        if (activeTab === 'changes') {
            return combined.filter(item =>
                ['UPDATE', 'STATUS_CHANGE', 'ASSIGNMENT'].includes(item.action)
            );
        }

        return combined;
    }, [auditLogs, flowHistory, activeTab, searchQuery]);

    const toggleExpand = (idx) => {
        setExpandedItems(prev => ({ ...prev, [idx]: !prev[idx] }));
    };

    const getActionConfig = (action) => {
        return ACTION_CONFIG[action] || {
            icon: Clock,
            color: "bg-gray-400",
            label: action?.replace(/_/g, ' ') || 'Event'
        };
    };

    const formatDate = (timestamp) => {
        const date = new Date(timestamp);
        const now = new Date();
        const diff = now - date;
        const minutes = Math.floor(diff / 60000);
        const hours = Math.floor(diff / 3600000);
        const days = Math.floor(diff / 86400000);

        if (minutes < 1) return 'Just now';
        if (minutes < 60) return `${minutes}m ago`;
        if (hours < 24) return `${hours}h ago`;
        if (days < 7) return `${days}d ago`;
        return date.toLocaleDateString() + ' ' + date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    };

    // Helper to format complex values
    const formatComplexValue = (val, fieldName) => {
        if (val === null || val === undefined) return '-';
        if (typeof val !== 'object') return String(val);

        // Handle Employee Array specifically if possible
        if (Array.isArray(val) && (fieldName === 'Employee' || fieldName === 'employee')) {
            return `${val.length} employees`;
        }

        // Generic object/array fallback
        try {
            const str = JSON.stringify(val);
            return str.length > 50 ? str.substring(0, 47) + '...' : str;
        } catch (e) {
            return '[Complex Data]';
        }
    };

    // Smart diff for complex objects
    const renderComplexDiff = (change) => {
        // Special handling for Employee array diffs
        if ((change.field === 'Employee' || change.field === 'employee') && Array.isArray(change.newValue)) {
            const oldArr = Array.isArray(change.previousValue) ? change.previousValue : [];
            const newArr = change.newValue;

            // Detect changes
            const diffs = [];
            newArr.forEach(emp => {
                const oldEmp = oldArr.find(e => e._id === emp._id);
                if (!oldEmp) {
                    diffs.push(`Added ${emp.name}`);
                } else {
                    // Check for Error changes
                    const oldErrs = oldEmp.employeeErrors || [];
                    const newErrs = emp.employeeErrors || [];
                    if (newErrs.length > oldErrs.length) diffs.push(`Added error to ${emp.name}`);
                    else if (newErrs.length < oldErrs.length) diffs.push(`Removed error from ${emp.name}`);

                    // Check for Worklog changes
                    // if (JSON.stringify(oldEmp.workLogs) !== JSON.stringify(emp.workLogs)) diffs.push(`Updated logs for ${emp.name}`);
                }
            });

            if (diffs.length > 0) {
                return (
                    <div className="flex flex-col gap-1">
                        {diffs.map((d, i) => <span key={i} className="text-xs">{d}</span>)}
                    </div>
                );
            }
        }

        // Default Side-by-Side
        return (
            <div className="flex items-center gap-2 mt-1">
                <span className="text-destructive line-through text-[11px] truncate max-w-[150px]" title={typeof change.previousValue === 'object' ? JSON.stringify(change.previousValue) : change.previousValue}>
                    {formatComplexValue(change.previousValue, change.field)}
                </span>
                <span className="text-muted-foreground">→</span>
                <span className="text-green-600 dark:text-green-400 text-[11px] truncate max-w-[150px]" title={typeof change.newValue === 'object' ? JSON.stringify(change.newValue) : change.newValue}>
                    {formatComplexValue(change.newValue, change.field)}
                </span>
            </div>
        );
    };

    const renderChangeDetails = (changes) => {
        if (!changes || changes.length === 0) return null;

        return (
            <div className="mt-2 space-y-1">
                {changes.map((change, idx) => (
                    <div key={idx} className="text-xs bg-muted/50 rounded p-2 border border-border">
                        <span className="font-medium text-muted-foreground">
                            {change.fieldLabel || change.field}:
                        </span>
                        {renderComplexDiff(change)}
                    </div>
                ))}
            </div>
        );
    };

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col p-0 gap-0">
                <DialogHeader className="p-4 border-b border-border space-y-0 flex-row items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="p-2 rounded-lg bg-gradient-to-br from-purple-500/20 to-pink-500/20">
                            <History className="w-5 h-5 text-purple-500" />
                        </div>
                        <div>
                            <DialogTitle className="text-lg font-bold bg-gradient-to-r from-purple-600 to-pink-600 bg-clip-text text-transparent">
                                Change History
                            </DialogTitle>
                            <p className="text-xs text-muted-foreground">{entityName || 'Task'} • {combinedHistory.length} events</p>
                        </div>
                    </div>
                </DialogHeader>

                <div className="p-4 flex-1 overflow-hidden flex flex-col">
                    {/* Search & Filter Bar */}
                    <div className="flex gap-3 mb-4 items-center">
                        <div className="relative flex-1">
                            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="Search by user or action..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="pl-8 h-8"
                            />
                        </div>

                        <Tabs value={activeTab} onValueChange={setActiveTab} className="h-8">
                            <TabsList className="h-8">
                                <TabsTrigger value="all" className="h-6 text-xs">All</TabsTrigger>
                                <TabsTrigger value="changes" className="h-6 text-xs">Changes</TabsTrigger>
                                <TabsTrigger value="qc" className="h-6 text-xs">QC</TabsTrigger>
                            </TabsList>
                        </Tabs>
                    </div>

                    <Separator className="mb-4" />

                    {loading ? (
                        <div className="flex items-center justify-center py-12">
                            <Loader2 className="h-8 w-8 animate-spin text-primary" />
                            <p className="ml-4 text-muted-foreground">Loading history...</p>
                        </div>
                    ) : combinedHistory.length === 0 ? (
                        <div className="text-center py-12 text-muted-foreground">
                            <History className="w-12 h-12 mx-auto mb-2 opacity-50" />
                            <p>No history found</p>
                        </div>
                    ) : (
                        <div className="flex-1 overflow-y-auto pr-4 -mr-4 min-h-0">
                            <div className="relative pl-8 pb-4">
                                {/* Timeline line */}
                                <div className="absolute left-3 top-2 bottom-2 w-0.5 bg-gradient-to-b from-blue-500 via-purple-500 to-green-500 rounded-full" />

                                {combinedHistory.map((event, idx) => {
                                    const config = getActionConfig(event.action);
                                    const Icon = config.icon;
                                    const isExpanded = expandedItems[idx];
                                    const hasDetails = event.changes?.length > 0 || event.actionDescription || event.notes;

                                    return (
                                        <div
                                            key={idx}
                                            className={`relative pb-4 ${idx === 0 ? 'animate-in fade-in slide-in-from-left-4' : ''}`}
                                        >
                                            {/* Timeline dot */}
                                            <div className={`absolute -left-5 w-6 h-6 rounded-full ${config.color} flex items-center justify-center shadow-lg ring-4 ring-background`}>
                                                <Icon className="w-3 h-3 text-white" />
                                            </div>

                                            <div
                                                className={`ml-4 bg-card rounded-xl p-3 transition-all hover:shadow-md cursor-pointer border ${idx === 0 ? 'border-primary/30' : 'border-border'}`}
                                                onClick={() => hasDetails && toggleExpand(idx)}
                                            >
                                                <div className="flex justify-between items-start">
                                                    <div className="flex-1">
                                                        <div className="flex items-center gap-2 flex-wrap">
                                                            <Badge
                                                                className={`${config.color} text-white hover:${config.color} border-0 text-[10px]`}
                                                            >
                                                                {config.label}
                                                            </Badge>
                                                            {idx === 0 && (
                                                                <Badge variant="outline" className="text-[10px] border-primary text-primary">
                                                                    Latest
                                                                </Badge>
                                                            )}
                                                            {event.source === 'flow' && (
                                                                <Badge variant="secondary" className="text-[10px]">
                                                                    QC Flow
                                                                </Badge>
                                                            )}
                                                        </div>
                                                        <div className="flex items-center gap-2 mt-1.5">
                                                            <User className="w-3 h-3 text-muted-foreground" />
                                                            <span className="text-sm font-medium text-foreground">
                                                                {event.userName || 'System'}
                                                            </span>
                                                        </div>
                                                        {(event.actionDescription || event.notes) && (
                                                            <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                                                                {event.actionDescription || event.notes}
                                                            </p>
                                                        )}
                                                    </div>
                                                    <div className="flex items-center gap-2 ml-2">
                                                        <TooltipProvider>
                                                            <Tooltip>
                                                                <TooltipTrigger asChild>
                                                                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                                                                        <Calendar className="w-3 h-3" />
                                                                        {formatDate(event.timestamp)}
                                                                    </div>
                                                                </TooltipTrigger>
                                                                <TooltipContent>
                                                                    <p>{new Date(event.timestamp).toLocaleString()}</p>
                                                                </TooltipContent>
                                                            </Tooltip>
                                                        </TooltipProvider>

                                                        {hasDetails && (
                                                            isExpanded
                                                                ? <ChevronUp className="w-4 h-4 text-muted-foreground" />
                                                                : <ChevronDown className="w-4 h-4 text-muted-foreground" />
                                                        )}
                                                    </div>
                                                </div>

                                                {/* Expanded details */}
                                                {isExpanded && hasDetails && (
                                                    <div className="mt-3 pt-3 border-t border-border">
                                                        {(event.actionDescription || event.notes) && (
                                                            <div className="flex items-start gap-2 text-sm text-foreground/80 mb-2">
                                                                <MessageCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                                                                <p>{event.actionDescription || event.notes}</p>
                                                            </div>
                                                        )}
                                                        {renderChangeDetails(event.changes)}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </div>

                <DialogFooter className="p-4 border-t border-border">
                    <Button
                        variant="ghost"
                        onClick={fetchHistory}
                        disabled={loading}
                        className="gap-2"
                    >
                        {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                        Refresh
                    </Button>
                    <Button onClick={onClose}>
                        Close
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
