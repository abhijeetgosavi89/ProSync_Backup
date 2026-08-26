"use client";

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { RefreshCw, AlertTriangle } from "lucide-react";

/**
 * Shared shell for every dashboard card.
 *
 * Each card owns its own loading and error state and renders them inside its
 * own boundary. One model timeout must not blank the whole dashboard — that is
 * the same failure mode as a single malformed notification poisoning the
 * employee dashboard, and it is far more likely here because every card makes
 * an independent network call against a shared, rate-limited budget.
 */
export default function DashboardCard({
    title,
    description,
    icon: Icon,
    loading,
    error,
    onRefresh,
    footer,
    children,
    className = "",
}) {
    return (
        <Card className={`flex flex-col ${className}`}>
            <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <CardTitle className="flex items-center gap-2 text-base">
                            {Icon && <Icon size={16} className="shrink-0" />}
                            <span className="truncate">{title}</span>
                        </CardTitle>
                        {description && <CardDescription className="mt-1">{description}</CardDescription>}
                    </div>
                    {onRefresh && (
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={onRefresh}
                            disabled={loading}
                            aria-label={`Refresh ${title}`}
                        >
                            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
                        </Button>
                    )}
                </div>
            </CardHeader>

            <CardContent className="flex-1 space-y-3">
                {error ? (
                    // The actual server message, not "something went wrong" — a
                    // quota block and a model timeout need different responses
                    // from the reader, and only the message distinguishes them.
                    <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3">
                        <p className="flex items-start gap-2 text-sm text-destructive">
                            <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                            <span>{error}</span>
                        </p>
                        {onRefresh && (
                            <Button variant="outline" size="sm" className="mt-3" onClick={onRefresh}>
                                Try again
                            </Button>
                        )}
                    </div>
                ) : loading ? (
                    <div className="space-y-2" aria-busy="true">
                        <div className="h-3 w-3/4 animate-pulse rounded bg-muted" />
                        <div className="h-3 w-full animate-pulse rounded bg-muted" />
                        <div className="h-3 w-5/6 animate-pulse rounded bg-muted" />
                    </div>
                ) : (
                    children
                )}
            </CardContent>

            {footer && <div className="border-t px-6 py-3 text-xs text-muted-foreground">{footer}</div>}
        </Card>
    );
}
