"use client";
import React from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

/**
 * PageLoadingSkeleton - Global loading state for pages
 * Use when loading a full page or major section
 */
export function PageLoadingSkeleton({ type = "dashboard" }) {
    if (type === "dashboard") {
        return (
            <div className="p-4 space-y-6 animate-in fade-in duration-500">
                {/* Header */}
                <div className="flex justify-between items-center">
                    <div className="space-y-2">
                        <Skeleton className="h-8 w-48" />
                        <Skeleton className="h-4 w-32" />
                    </div>
                    <Skeleton className="h-10 w-24" />
                </div>

                {/* KPI Cards */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {[1, 2, 3, 4].map((i) => (
                        <Card key={i} className="p-4">
                            <Skeleton className="h-4 w-20 mb-2" />
                            <Skeleton className="h-8 w-16" />
                        </Card>
                    ))}
                </div>

                {/* Chart Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <Card className="p-4">
                        <Skeleton className="h-5 w-40 mb-4" />
                        <Skeleton className="h-[250px] w-full rounded-lg" />
                    </Card>
                    <Card className="p-4">
                        <Skeleton className="h-5 w-40 mb-4" />
                        <Skeleton className="h-[250px] w-full rounded-lg" />
                    </Card>
                </div>
            </div>
        );
    }

    if (type === "table") {
        return (
            <div className="p-4 space-y-4 animate-in fade-in duration-500">
                {/* Search and Filters */}
                <div className="flex gap-4">
                    <Skeleton className="h-10 w-64" />
                    <Skeleton className="h-10 w-32" />
                    <Skeleton className="h-10 w-32" />
                </div>

                {/* Table Header */}
                <div className="border rounded-lg overflow-hidden">
                    <div className="bg-gray-50 dark:bg-gray-800 p-3 flex gap-4">
                        {[1, 2, 3, 4, 5].map((i) => (
                            <Skeleton key={i} className="h-4 flex-1" />
                        ))}
                    </div>

                    {/* Table Rows */}
                    {[1, 2, 3, 4, 5, 6].map((row) => (
                        <div key={row} className="p-3 border-t flex gap-4">
                            {[1, 2, 3, 4, 5].map((col) => (
                                <Skeleton key={col} className="h-4 flex-1" />
                            ))}
                        </div>
                    ))}
                </div>
            </div>
        );
    }

    if (type === "form") {
        return (
            <div className="p-6 space-y-6 animate-in fade-in duration-500">
                <Skeleton className="h-8 w-48" />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {[1, 2, 3, 4, 5, 6].map((i) => (
                        <div key={i} className="space-y-2">
                            <Skeleton className="h-4 w-24" />
                            <Skeleton className="h-10 w-full" />
                        </div>
                    ))}
                </div>

                <div className="flex gap-4 pt-4">
                    <Skeleton className="h-10 w-24" />
                    <Skeleton className="h-10 w-24" />
                </div>
            </div>
        );
    }

    // Default card layout
    return (
        <div className="p-4 space-y-4 animate-in fade-in duration-500">
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-4 w-32" />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
                {[1, 2, 3].map((i) => (
                    <Card key={i}>
                        <CardHeader>
                            <Skeleton className="h-5 w-32" />
                        </CardHeader>
                        <CardContent>
                            <Skeleton className="h-32 w-full rounded-lg" />
                        </CardContent>
                    </Card>
                ))}
            </div>
        </div>
    );
}

/**
 * WidgetSkeleton - Loading state for individual widgets
 */
export function WidgetSkeleton({ height = "250px" }) {
    return (
        <Card className="animate-pulse">
            <CardHeader className="pb-2">
                <Skeleton className="h-5 w-40" />
            </CardHeader>
            <CardContent>
                <Skeleton className={`w-full rounded-lg`} style={{ height }} />
            </CardContent>
        </Card>
    );
}

/**
 * TableRowSkeleton - Loading state for table rows
 */
export function TableRowSkeleton({ columns = 5, rows = 5 }) {
    return (
        <>
            {Array.from({ length: rows }).map((_, rowIndex) => (
                <div
                    key={rowIndex}
                    className="flex gap-4 p-3 border-b animate-pulse"
                >
                    {Array.from({ length: columns }).map((_, colIndex) => (
                        <Skeleton key={colIndex} className="h-4 flex-1" />
                    ))}
                </div>
            ))}
        </>
    );
}

/**
 * CardSkeleton - Loading state for card content
 */
export function CardSkeleton() {
    return (
        <Card className="animate-pulse">
            <CardHeader>
                <Skeleton className="h-5 w-32" />
                <Skeleton className="h-3 w-24" />
            </CardHeader>
            <CardContent className="space-y-3">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
            </CardContent>
        </Card>
    );
}

export default PageLoadingSkeleton;
