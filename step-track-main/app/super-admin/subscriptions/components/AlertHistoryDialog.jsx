"use client";

import React, { useEffect, useState } from "react";
import { GetCall, toastApiError } from "@/app/assets/apicall";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { formatDate, formatDateTime } from "./subscriptionUtils";

/**
 * Full alert audit trail for one subscription: how many went out, how many
 * failed, and the exact error for each failure.
 *
 * A reminder system that fails quietly is worse than no reminder system, so
 * failures are shown as prominently as successes.
 */
export default function AlertHistoryDialog({
    subscription,
    open,
    onOpenChange,
    token,
}) {
    const [loading, setLoading] = useState(false);
    const [summary, setSummary] = useState(null);
    const [history, setHistory] = useState([]);

    useEffect(() => {
        if (!open || !subscription?._id || !token) return;

        let cancelled = false;

        (async () => {
            setLoading(true);
            try {
                const res = await GetCall(
                    `subscriptions/${subscription._id}/alert-history`,
                    {},
                    token,
                    { suppressErrorToast: true }
                );
                if (cancelled) return;
                setSummary(res?.data?.summary || null);
                setHistory(res?.data?.history || []);
            } catch (error) {
                if (cancelled) return;
                console.error("Error loading alert history:", error);
                toastApiError(error, "Couldn't load alert history");
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();

        return () => { cancelled = true; };
    }, [open, subscription?._id, token]);

    const statusBadge = (status) => {
        if (status === "sent") return <Badge variant="secondary">Sent</Badge>;
        if (status === "failed") return <Badge variant="destructive">Failed</Badge>;
        return <Badge variant="outline">Skipped</Badge>;
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>Alert history</DialogTitle>
                    <DialogDescription>
                        Every reminder attempt for {subscription?.name}.
                    </DialogDescription>
                </DialogHeader>

                {loading ? (
                    <div className="space-y-3 py-2">
                        {[...Array(4)].map((_, i) => (
                            <Skeleton key={i} className="h-16 w-full" />
                        ))}
                    </div>
                ) : (
                    <div className="space-y-4">
                        {/* Summary */}
                        <div className="grid grid-cols-3 gap-3">
                            <SummaryTile
                                label="Sent"
                                value={summary?.alertsSentCount ?? 0}
                            />
                            <SummaryTile
                                label="Failed"
                                value={summary?.alertsFailedCount ?? 0}
                                warn={(summary?.alertsFailedCount ?? 0) > 0}
                            />
                            <SummaryTile
                                label="Total attempts"
                                value={summary?.totalAttempts ?? 0}
                            />
                        </div>

                        {summary?.lastAlertAt && (
                            <p className="text-xs text-muted-foreground">
                                Last attempt {formatDateTime(summary.lastAlertAt)} —{" "}
                                <span
                                    className={
                                        summary.lastAlertStatus === "failed"
                                            ? "text-destructive font-medium"
                                            : "text-foreground"
                                    }
                                >
                                    {summary.lastAlertStatus}
                                </span>
                            </p>
                        )}

                        {/* Timeline */}
                        {history.length === 0 ? (
                            <div className="py-10 text-center">
                                <div className="text-3xl mb-2">📭</div>
                                <p className="text-sm text-muted-foreground">
                                    No reminders have been sent yet.
                                </p>
                                <p className="text-xs text-muted-foreground mt-1">
                                    They&apos;ll appear here once a reminder date is reached.
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-2">
                                {history.map((entry) => (
                                    <div
                                        key={entry._id || `${entry.sentAt}-${entry.daysBefore}`}
                                        className={`rounded-lg border p-3 ${entry.status === "failed"
                                            ? "border-destructive/40 bg-destructive/5"
                                            : "border-border bg-card"
                                            }`}
                                    >
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    {statusBadge(entry.status)}
                                                    <span className="text-sm font-medium text-foreground">
                                                        {entry.daysBefore}-day reminder
                                                    </span>
                                                    {entry.attempt > 1 && (
                                                        <Badge variant="outline" className="text-[10px]">
                                                            attempt {entry.attempt}
                                                        </Badge>
                                                    )}
                                                </div>
                                                {entry.subject && (
                                                    <p className="text-xs text-muted-foreground mt-1 truncate">
                                                        {entry.subject}
                                                    </p>
                                                )}
                                                {entry.recipients?.length > 0 && (
                                                    <p className="text-xs text-muted-foreground mt-1">
                                                        To: {entry.recipients.join(", ")}
                                                    </p>
                                                )}
                                                {entry.error && (
                                                    <p className="text-xs text-destructive mt-1.5">
                                                        <strong>Error:</strong> {entry.error}
                                                    </p>
                                                )}
                                                {entry.reason && (
                                                    <p className="text-xs text-amber-600 dark:text-amber-500 mt-1.5">
                                                        {entry.reason}
                                                    </p>
                                                )}
                                            </div>
                                            <div className="text-right shrink-0">
                                                <p className="text-xs text-muted-foreground">
                                                    {formatDateTime(entry.sentAt)}
                                                </p>
                                                <p className="text-[11px] text-muted-foreground mt-0.5">
                                                    for {formatDate(entry.targetDate)}
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}

function SummaryTile({ label, value, warn }) {
    return (
        <div
            className={`rounded-lg border p-3 text-center ${warn ? "border-destructive/50 bg-destructive/5" : "border-border"
                }`}
        >
            <p className="text-xs text-muted-foreground">{label}</p>
            <p
                className={`text-xl font-semibold mt-0.5 ${warn ? "text-destructive" : "text-foreground"
                    }`}
            >
                {value}
            </p>
        </div>
    );
}
