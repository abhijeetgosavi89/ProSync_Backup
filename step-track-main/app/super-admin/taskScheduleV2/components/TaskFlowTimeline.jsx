"use client";

import React, { useState, useEffect } from "react";
import {
    Card,
    CardHeader,
    CardContent,
    CardTitle,
    CardDescription,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip";
import {
    History,
    Play,
    AlertTriangle,
    CheckCircle2,
    FileEdit,
    RefreshCw,
    Eye,
    Shield,
    User,
    Clock,
    MessageCircle,
    ChevronDown,
    ChevronUp,
    Loader2,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { GetCall } from "@/app/assets/apicall";

/**
 * 📜 TaskFlowTimeline - Visual Timeline of Task Lifecycle
 *
 * Features:
 * - Animated vertical timeline
 * - Color-coded event types
 * - Expandable event details
 * - Standardized shadcn/ui components
 */

const EVENT_CONFIG = {
    review_started: { icon: Play, color: "bg-blue-500", label: "Review Started" },
    error_added: { icon: AlertTriangle, color: "bg-red-500", label: "Error Added" },
    rectification_submitted: {
        icon: FileEdit,
        color: "bg-purple-500",
        label: "Rectification Submitted",
    },
    rectification_verified: {
        icon: CheckCircle2,
        color: "bg-green-500",
        label: "Rectification Verified",
    },
    cleared: { icon: Shield, color: "bg-emerald-500", label: "QC Cleared" },
    reopened: { icon: RefreshCw, color: "bg-amber-500", label: "Task Reopened" },
    CREATE: { icon: Play, color: "bg-blue-400", label: "Created" },
    UPDATE: { icon: FileEdit, color: "bg-gray-500", label: "Updated" },
    STATUS_CHANGE: { icon: Eye, color: "bg-indigo-500", label: "Status Changed" },
    ASSIGNMENT: { icon: User, color: "bg-teal-500", label: "Assignment" },
    ERROR_ADDED: { icon: AlertTriangle, color: "bg-red-400", label: "Error Logged" },
    QC_REVIEW_STARTED: {
        icon: Eye,
        color: "bg-blue-500",
        label: "QC Review Started",
    },
    ERROR_RECTIFIED: { icon: FileEdit, color: "bg-purple-400", label: "Error Rectified" },
    RECTIFICATION_VERIFIED: {
        icon: CheckCircle2,
        color: "bg-green-400",
        label: "Verified",
    },
    QC_CLEARED: { icon: Shield, color: "bg-emerald-400", label: "QC Cleared" },
    TASK_REOPENED: { icon: RefreshCw, color: "bg-amber-400", label: "Reopened" },
};

export default function TaskFlowTimeline({ taskId, compact = false }) {
    const [loading, setLoading] = useState(true);
    const [history, setHistory] = useState([]);
    const [expandedItems, setExpandedItems] = useState({});

    useEffect(() => {
        if (taskId) {
            fetchHistory();
        }
    }, [taskId]);

    const fetchHistory = async () => {
        setLoading(true);
        try {
            const response = await GetCall(`task/${taskId}/flow-history`);
            if (response?.success) {
                setHistory(response.history || []);
            }
        } catch (error) {
            console.error("Error fetching history:", error);
        } finally {
            setLoading(false);
        }
    };

    const toggleExpand = (idx) => {
        setExpandedItems((prev) => ({ ...prev, [idx]: !prev[idx] }));
    };

    const getEventConfig = (action) => {
        return (
            EVENT_CONFIG[action] || {
                icon: Clock,
                color: "bg-muted",
                label: action?.replace(/_/g, " ") || "Event",
            }
        );
    };

    if (loading) {
        return (
            <Card className="shadow-sm">
                <CardContent className="flex justify-center items-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin text-primary" />
                </CardContent>
            </Card>
        );
    }

    if (history.length === 0) {
        return (
            <Card className="shadow-sm">
                <CardContent className="text-center py-8 text-muted-foreground">
                    <History className="w-8 h-8 mx-auto mb-2 opacity-50" />
                    <p className="text-sm">No timeline events yet</p>
                </CardContent>
            </Card>
        );
    }

    return (
        <Card className="shadow-sm overflow-hidden">
            <CardHeader className="pb-3 bg-muted/20">
                <div className="flex items-center gap-2">
                    <History className="w-4 h-4 text-primary" />
                    <div>
                        <CardTitle className="text-base">Task Timeline</CardTitle>
                        <CardDescription>{history.length} events recorded</CardDescription>
                    </div>
                </div>
            </CardHeader>
            <Separator />
            <CardContent className="p-0">
                <ScrollArea className={compact ? "h-64" : "h-[500px]"}>
                    <div className="p-4 pl-6 relative">
                        {/* Vertical Line */}
                        <div className="absolute left-[27px] top-4 bottom-4 w-[2px] bg-border" />

                        <div className="space-y-6">
                            {history.map((event, idx) => {
                                const config = getEventConfig(event.action);
                                const Icon = config.icon;
                                const isExpanded = expandedItems[idx];
                                const hasDetails =
                                    event.notes || event.description || event.changes?.length > 0;
                                const timeAgo = event.timestamp
                                    ? formatDistanceToNow(new Date(event.timestamp), {
                                        addSuffix: true,
                                    })
                                    : "Unknown time";

                                return (
                                    <div
                                        key={idx}
                                        className="relative pl-8 group"
                                    >
                                        {/* Icon Dot */}
                                        <div
                                            className={`absolute left-0 top-1 w-6 h-6 rounded-full flex items-center justify-center text-white shadow-sm ring-4 ring-background z-10 ${config.color}`}
                                        >
                                            <Icon className="w-3 h-3" />
                                        </div>

                                        {/* Content */}
                                        <div
                                            className={`bg-muted/30 rounded-lg p-3 border border-transparent transition-colors hover:border-border hover:bg-muted/50 cursor-pointer ${idx === 0 ? "ring-1 ring-primary/20 bg-primary/5" : ""
                                                }`}
                                            onClick={() => hasDetails && toggleExpand(idx)}
                                        >
                                            <div className="flex justify-between items-start gap-2">
                                                <div className="space-y-1 flex-1">
                                                    <div className="flex items-center gap-2 flex-wrap">
                                                        <Badge
                                                            variant="secondary"
                                                            className="text-[10px] px-1.5 py-0 h-5 font-normal"
                                                        >
                                                            {config.label}
                                                        </Badge>
                                                        {idx === 0 && (
                                                            <Badge
                                                                variant="default"
                                                                className="text-[10px] px-1.5 py-0 h-5 bg-primary/80 hover:bg-primary/90"
                                                            >
                                                                Latest
                                                            </Badge>
                                                        )}
                                                    </div>
                                                    <p className="text-xs font-medium">
                                                        {event.performedBy || "System"}
                                                    </p>
                                                </div>

                                                <div className="flex items-center gap-1 text-muted-foreground">
                                                    <TooltipProvider>
                                                        <Tooltip>
                                                            <TooltipTrigger asChild>
                                                                <span className="text-[10px] whitespace-nowrap cursor-help hover:text-foreground transition-colors">
                                                                    {timeAgo}
                                                                </span>
                                                            </TooltipTrigger>
                                                            <TooltipContent side="left">
                                                                {new Date(event.timestamp).toLocaleString()}
                                                            </TooltipContent>
                                                        </Tooltip>
                                                    </TooltipProvider>

                                                    {hasDetails && (
                                                        <div className="ml-1">
                                                            {isExpanded ? (
                                                                <ChevronUp className="w-3.5 h-3.5" />
                                                            ) : (
                                                                <ChevronDown className="w-3.5 h-3.5" />
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>

                                            {/* Expanded Details */}
                                            {isExpanded && hasDetails && (
                                                <div className="mt-3 pt-3 border-t border-border/50 text-xs animate-in slide-in-from-top-1 duration-200">
                                                    {event.notes && (
                                                        <div className="flex gap-2 text-muted-foreground italic mb-2">
                                                            <MessageCircle className="w-3 h-3 mt-0.5 shrink-0" />
                                                            <p>"{event.notes}"</p>
                                                        </div>
                                                    )}
                                                    {event.description && (
                                                        <p className="text-muted-foreground mb-2">
                                                            {event.description}
                                                        </p>
                                                    )}
                                                    {event.changes?.length > 0 && (
                                                        <div className="space-y-1.5 bg-background rounded p-2 border border-border/50">
                                                            {event.changes.map((change, cIdx) => (
                                                                <div
                                                                    key={cIdx}
                                                                    className="flex flex-wrap gap-x-2 text-[10px]"
                                                                >
                                                                    <span className="font-semibold text-foreground">
                                                                        {change.fieldLabel || change.field}:
                                                                    </span>
                                                                    <span className="text-destructive line-through opacity-70">
                                                                        {JSON.stringify(change.previousValue)}
                                                                    </span>
                                                                    <span className="text-muted-foreground">
                                                                        →
                                                                    </span>
                                                                    <span className="text-emerald-600 font-medium dark:text-emerald-400">
                                                                        {JSON.stringify(change.newValue)}
                                                                    </span>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </ScrollArea>
            </CardContent>
        </Card>
    );
}
