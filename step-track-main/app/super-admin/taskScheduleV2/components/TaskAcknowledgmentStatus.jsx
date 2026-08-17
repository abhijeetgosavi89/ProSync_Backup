"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useSelector } from "react-redux";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, User, Loader2 } from "lucide-react";
import { GetCall } from "@/app/assets/apicall";

/**
 * ✋ TaskAcknowledgmentStatus
 * 
 * Shows a compact list of employees who haven't acknowledged the task yet.
 * Extracted from TaskLifecycleTimeline to provide a standalone acknowledgment tracker.
 */
export default function TaskAcknowledgmentStatus({ taskId, userToken }) {
    const [loading, setLoading] = useState(true);
    const [pendingAcks, setPendingAcks] = useState([]);

    const fetchStatus = useCallback(async () => {
        if (!taskId || !userToken) return;
        setLoading(true);
        try {
            const response = await GetCall(`task/${taskId}/lifecycle/timeline`, null, userToken);
            if (response?.data?.success) {
                setPendingAcks(response.data.pendingAcknowledgments || []);
            }
        } catch (error) {
            console.error("Error fetching acknowledgment status:", error);
        } finally {
            setLoading(false);
        }
    }, [taskId, userToken]);

    useEffect(() => {
        fetchStatus();
    }, [fetchStatus]);

    if (loading) {
        return (
            <div className="flex items-center gap-2 p-3 border rounded-lg bg-muted/20">
                <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                <span className="text-xs text-muted-foreground">Checking acknowledgments...</span>
            </div>
        );
    }

    if (pendingAcks.length === 0) return null;

    return (
        <div className="bg-amber-500/10 border border-amber-500/20 rounded-lg p-3 space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-amber-700 dark:text-amber-400">
                <AlertTriangle className="w-3.5 h-3.5" />
                Waiting for acknowledgment ({pendingAcks.length})
            </div>
            <div className="flex flex-wrap gap-1.5">
                {pendingAcks.map((p, i) => (
                    <Badge
                        key={i}
                        variant="outline"
                        className="text-[10px] px-2 py-0.5 border-amber-500/30 bg-white/50 dark:bg-black/20"
                    >
                        <User className="w-2.5 h-2.5 mr-1 text-amber-600" />
                        {p.employeeName} ({p.workType})
                    </Badge>
                ))}
            </div>
        </div>
    );
}
